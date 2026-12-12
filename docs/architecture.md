# Architecture

How the app is built, from a request to the Docker image. For the runtime base path mechanism in full, see [runtime-base-path.md](runtime-base-path.md).

## Overview

```mermaid
flowchart LR
  Browser["Browser<br/>todo-board.tsx"] -->|"fetch(withBasePath('/api/todos'))"| Routes["Route handlers<br/>app/api/"]
  Page["app/page.tsx<br/>static shell"] --> Loader["todo-loader.tsx<br/>Server Component"]
  Loader --> Service
  Routes -->|"zod validation"| Service["lib/todos/service.ts"]
  Service --> Store[("In-memory Map<br/>lib/todos/store.ts")]
```

## Base path

The base path comes only from `BASE_PATH` in `.env`. Production builds contain the marker `/__BASE_PATH__`, and `scripts/base-path-runtime.mjs` replaces it at every start. In short:

1. `next.config.ts` builds with the marker as `basePath`. In `next dev` it uses the real value from `.env` instead.
2. `pnpm build` copies `public/` and `.next/static/` into `.next/standalone/`, so that folder is a complete build.
3. At start-up the script:
   1. reads and validates `BASE_PATH`;
   2. copies the build to a working folder (`.next/runtime` locally, `/app/run` in Docker);
   3. replaces about 170 markers in 37 files, in under 200 ms;
   4. fixes the length prefix in prerendered `.meta` files;
   5. starts the server.
4. `<Link>` and the router add the base path themselves. Hand-built URLs use `withBasePath()` from `lib/base-path.ts`: the `fetch` calls in `lib/todos/api-client.ts`, the `Location` header and the OpenAPI server URL.

## Request flow

Route handlers in `app/api/` validate input with zod (`lib/todos/schema.ts`). They then call the service (`lib/todos/service.ts`), which reads and writes the store. Helpers in `lib/http.ts` parse bodies and build error responses, so every error has the shape `{ error: { code, message, details? } }`.

## Store

The store is a `Map` kept on `globalThis` (`lib/todos/store.ts`), so every route and every hot reload in development share one instance. The service returns copies, so callers cannot change stored todos by accident.

## Rendering

`next.config.ts` turns on Cache Components, so Next.js prerenders anything that does not read request data. An in-memory read does not count as request data. Every read path therefore calls `await connection()` first; otherwise the build would bake an empty list into the page.

The home page has a static shell (header and loading skeleton). The list streams in at request time, as `◐ /` (Partial Prerender) in the build output shows. The API routes are dynamic (`ƒ`), and `/api/openapi.json` is static (`○`).

## UI

`components/todos/todo-loader.tsx` is a Server Component. It reads the list and passes it to `todo-board.tsx`, a Client Component that holds the list state.

- Writes go through the typed client in `lib/todos/api-client.ts`. They are optimistic and roll back with an error toast if the server rejects them.
- Filtering, search and sorting run in the browser, using the same `applyQuery` function (`lib/todos/query.ts`) as the API.
- "Added 5 minutes ago" timestamps render only in the browser, which avoids hydration mismatches.
- UI primitives are shadcn/ui components (`components/ui/`, style `radix-nova`).

## Theme

An inline script in `app/layout.tsx` (`lib/theme-script.ts`) reads the saved theme from `localStorage` and sets `<html data-theme>` before the first paint, so the page does not flash.

Tailwind's `dark:` variant and the dark colour tokens in `app/globals.css` key off that attribute. The menu in `components/theme/` saves the choice, follows OS changes while set to System, and picks up changes made in other tabs.

## API spec

`lib/openapi.ts` builds the OpenAPI document from the zod schemas, through `z.toJSONSchema`. Its server URL is `withBasePath("/api")`, which is never empty, so the spec is valid at the root as well as under a base path.

## Docker image

The `Dockerfile` has four stages:

| Stage | Base | Does |
|---|---|---|
| `base` | `node:26-alpine` | Installs pnpm 12.25.1 |
| `deps` | `base` | `pnpm install --frozen-lockfile`, with a BuildKit cache for the pnpm store |
| `builder` | `base` | `pnpm build`: the standalone server, with `public` and `.next/static` copied in |
| `runner` | `node:26-alpine` | Copies the build to `/app/build` and the two base path scripts to `/app/scripts`, then runs the start script |

The runtime image:

- has no `BASE_PATH` baked in. The value comes from the environment at start-up (`env_file: .env` in Compose, or `docker run --env-file .env`);
- keeps the build read-only in `/app/build` (owned by root) and serves a fresh copy from `/app/run`;
- runs as the non-root user `nextjs` (uid 1001);
- listens on `0.0.0.0:5656`;
- has a `HEALTHCHECK` that calls `<BASE_PATH>/api/health` every 30 s, reading the base path from `/app/run/.base-path`;
- is about 300 MB.

`compose.yaml` also sets `init: true` for clean shutdown on `SIGTERM`, `restart: unless-stopped`, `cap_drop: [ALL]` and `no-new-privileges`.

`.dockerignore` keeps `node_modules`, `.next`, `.git`, `.env*` files and tests out of the build context.
