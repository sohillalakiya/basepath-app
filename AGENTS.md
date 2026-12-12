<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project: Todos app

A to-do app: REST API plus UI on Next.js 16.5 with Cache Components, shipped as a Docker image. Its purpose is a proof of concept for `basePath`: the base path comes only from `BASE_PATH` in `.env` and changes with a restart, never a rebuild. `README.md` is the GitHub landing page; the details live in `docs/` (`api.md`, `architecture.md`, `runtime-base-path.md`). Keep them in sync when behaviour, the API, the configuration or the layout changes. `docs/runtime-base-path.md` explains the base path design; update it when the base path mechanism, its scripts or the Next.js version change.

### Commands

- Package manager: pnpm 12.25.1 (`packageManager` in `package.json`). Do not use npm or yarn for dependencies.
- `pnpm dev` / `pnpm start` serve on port **5656**, under `BASE_PATH` from `.env` (copy `.env.example`).
- Before calling work done, run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`. Also run `pnpm test:e2e` (Docker) after changing anything about URLs, the build, the Dockerfile or the Next.js version.
- Container: `docker compose up --build -d`; health at `http://localhost:5656<BASE_PATH>/api/health`. After editing only `.env`, `docker compose up -d` is enough.
- Browser checks: bring the tab to the front (CDP `Page.bringToFront`). In a hidden tab React never reveals streamed Suspense content, so the list looks unhydrated and clicks do nothing.

### Rules

- **Storage is an in-memory `Map` on `globalThis`** (`lib/todos/store.ts`). Any server code that reads it must call `await connection()` from `next/server` first. Otherwise Cache Components prerenders the result at build time. After `pnpm build`, check that `/api/todos*` show as `ƒ` and `/` as `◐`.
- Do not add `export const dynamic` or `export const runtime` to routes; Cache Components rejects them.
- Type dynamic route context with the global `RouteContext<'/api/todos/[id]'>`; `params` is a Promise.
- Validate every request body and query with the zod schemas in `lib/todos/schema.ts`. Return errors only through `lib/http.ts`, so all errors keep the `{ error: { code, message, details? } }` shape.
- When an endpoint, field or error code changes, update `lib/openapi.ts`, `lib/openapi.test.ts`, `docs/api.md` and the API table in `README.md`.
- Client components must not import `lib/todos/schema.ts`, because that pulls zod into the browser bundle. Import limits from `lib/todos/limits.ts` and types from `lib/todos/types.ts`.
- Filtering, search and sorting live in `lib/todos/query.ts`, shared by the API and the UI. Change them there, not in one side only.
- Add UI primitives with `pnpm dlx shadcn@latest add <name>` (style `radix-nova`), not by hand.
- Dark mode keys off `<html data-theme="dark">`, which the inline script in `app/layout.tsx` sets. Use Tailwind `dark:` classes; do not add `next-themes`.
- The port (5656) appears in `package.json` scripts, the `Dockerfile` (`PORT`, `EXPOSE`) and `compose.yaml`. Change all of them together.
- **Never hard-code the base path.** It exists only as `BASE_PATH` in `.env`. Production builds bake in the marker `/__BASE_PATH__`, which `scripts/base-path-runtime.mjs` replaces at start-up; `pnpm dev` uses the real value. Do not write the marker anywhere except `scripts/base-path.mjs`.
- Start production only through `scripts/base-path-runtime.mjs start` (the `pnpm start` script and the Dockerfile `CMD`). `next start` or `node server.js` on the raw build would serve under `/__BASE_PATH__`.
- `.env` is git-ignored; `.env.example` is the committed template. A new environment variable goes into `.env.example` and the Configuration table in `README.md`.
- `<Link>`, the router and `redirect()` add the base path. Hand-built URLs do not: wrap them in `withBasePath()` from `lib/base-path.ts` (`fetch` calls, headers such as `Location`, URLs in documents, `next/image` `src`).
- Use the base path only by concatenation. Never branch on it (`basePath || "/"`, `if (basePath)`): the build sees the marker, and the minifier folds such expressions before the marker is replaced. For a fallback, add a fixed suffix instead, as `lib/openapi.ts` does with `withBasePath("/api")`.
- In route handlers, `request.nextUrl.basePath` is always `""` and `request.url` has the base path removed. Neither tells you the base path.
- The start script also rewrites the length prefix of `postponed` in `.next/server/app/*.meta` (Partial Prerendering state). If a Next.js upgrade adds another length-prefixed field holding the marker, pages fall back to client rendering (React error #419, `Failed to parse postponed state` in the server log). `pnpm test:e2e` checks for this.
- Tests sit next to the code (`*.test.ts`, Vitest). Route handler tests mock `connection` with `vi.mock("next/server")`.
