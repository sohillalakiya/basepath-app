# Change the Next.js base path without rebuilding

This guide shows how to serve a Next.js app under a URL path (its **base path**) that you set in a `.env` file, and change that path later by **restarting** the app, never rebuilding it. It works the same locally and in Docker.

This repository is the working example. Every snippet below comes from its files, and the [file reference](#file-reference) at the end lists them.

> Tested with Next.js 16.5.1 (App Router, Cache Components, `output: "standalone"`), Node.js 26, Docker Compose 5.8.

## Contents

1. [The problem](#1-the-problem)
2. [The idea in one picture](#2-the-idea-in-one-picture)
3. [Set it up](#3-set-it-up)
4. [Use it](#4-use-it)
5. [Rules for app code](#5-rules-for-app-code)
6. [Pitfalls and how they are solved](#6-pitfalls-and-how-they-are-solved)
7. [Check that it works](#7-check-that-it-works)
8. [Limits and risks](#8-limits-and-risks)
9. [Other approaches](#9-other-approaches)
10. [File reference](#file-reference)

---

## 1. The problem

A base path moves the whole app under a prefix:

| Without a base path | With `basePath: "/todo"` |
|---|---|
| `http://localhost:5656/` | `http://localhost:5656/todo` |
| `/api/todos` | `/todo/api/todos` |
| `/_next/static/...` | `/todo/_next/static/...` |

Next.js has a `basePath` option for this, but its documentation says:

> This value must be set at build time and cannot be changed without re-building as the value is inlined in the client-side bundles.

`next build` writes the value into many files: the server config, the routing rules, the prerendered HTML and the browser JavaScript. So, normally:

- every base path needs its own build, and
- in Docker, every base path needs its own image.

**Goal:** set the base path in **one place**, `.env`. Changing it should need no code change, no Docker build argument and no rebuild. A restart should be enough.

## 2. The idea in one picture

Think of a form with a blank to fill in. We build the app once with a blank, a fixed marker `/__BASE_PATH__`. When the app starts, a small script reads `.env` and writes the real value into the blank.

```mermaid
flowchart LR
  A["next build<br/>basePath = /__BASE_PATH__"] --> B[".next/standalone<br/>(build with markers)"]
  B -->|"each start"| C["start script<br/>reads BASE_PATH from .env"]
  C --> D["copy of the build<br/>markers replaced with /todo"]
  D --> E["Next.js server<br/>http://host/todo"]
```

- The build happens **once**. It never reads `BASE_PATH`.
- Each start makes a fresh copy of the build and fills in the value. The original build is never modified, so the next start can use a different value.
- Filling in takes under 200 ms. In this app that is about 170 markers in 37 files.
- In development (`next dev`) no marker is used. The config reads `BASE_PATH` from `.env` directly.

## 3. Set it up

### Step 1: Validation and the marker

`scripts/base-path.mjs` holds the marker and the rule for valid values. It is plain JavaScript, so both `next.config.ts` and the start script can import it.

```js
export const BASE_PATH_PLACEHOLDER = "/__BASE_PATH__";

const MAX_LENGTH = 100;
const SEGMENT = /^[A-Za-z0-9_-]+$/;

export function parseBasePath(value) {
  const raw = (value ?? "").trim();
  if (raw === "" || raw === "/") return "";          // root

  const path = raw.endsWith("/") ? raw.slice(0, -1) : raw;
  const segments = path.split("/").slice(1);
  const valid =
    path.startsWith("/") &&
    path.length <= MAX_LENGTH &&
    segments.every((segment) => SEGMENT.test(segment)) &&
    !path.includes(BASE_PATH_PLACEHOLDER.slice(1));

  if (!valid) throw new Error(`Invalid BASE_PATH ${JSON.stringify(value)}: ...`);
  return path;                                         // e.g. "/todo"
}
```

The value ends up inside JavaScript, JSON, HTML and a routing regex. The rule is therefore strict: only letters, digits, `-` and `_` in each part. Anything else is rejected, not escaped. This also blocks injection through `.env`.

### Step 2: `next.config.ts`

Export a **function** of the build phase. Use the real value in development and the marker for everything else.

```ts
import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { BASE_PATH_PLACEHOLDER, parseBasePath } from "./scripts/base-path.mjs";

export default function nextConfig(phase: string): NextConfig {
  const basePath =
    phase === PHASE_DEVELOPMENT_SERVER
      ? parseBasePath(process.env.BASE_PATH)
      : BASE_PATH_PLACEHOLDER;

  return {
    basePath,
    // For code that builds URLs itself (Step 3).
    env: { NEXT_PUBLIC_BASE_PATH: basePath },
    output: "standalone",
    async headers() {
      // basePath: false, so 404s outside the base path get the headers too.
      return [{ source: "/:path*", basePath: false, headers: securityHeaders }];
    },
    // ...the rest of your config
  };
}
```

- Next.js loads `.env` before it loads the config, so `process.env.BASE_PATH` is available here.
- `output: "standalone"` produces a self-contained server in `.next/standalone`. That folder is what the start script copies.

### Step 3: A helper for hand-built URLs

`<Link>`, `useRouter()` and `redirect()` add the base path by themselves. Plain `fetch()` calls, response headers and URLs you build by hand do not. `lib/base-path.ts` handles those:

```ts
export function getBasePath(): string {
  return process.env.NEXT_PUBLIC_BASE_PATH ?? "";
}

export function withBasePath(path: `/${string}`): string {
  return `${getBasePath()}${path}`;
}
```

Use it everywhere a URL is built by hand:

```ts
// lib/todos/api-client.ts: browser fetch
const res = await fetch(withBasePath(path), { ... });

// app/api/todos/route.ts: Location header
headers: { Location: withBasePath(`/api/todos/${todo.id}`) },

// lib/openapi.ts: OpenAPI server URL (never empty, see Pitfall 2)
servers: [{ url: withBasePath("/api") }],
```

In a production build, `process.env.NEXT_PUBLIC_BASE_PATH` is inlined as `"/__BASE_PATH__"`, and the start script replaces it like every other marker.

### Step 4: The start script

`scripts/base-path-runtime.mjs` has three commands:

| Command | When | What it does |
|---|---|---|
| `assemble` | right after `next build` | Copies `public/` and `.next/static/` into `.next/standalone/`, so that folder is a complete build. |
| `prepare --source <dir> --out <dir>` | at start-up | Copies the build to `<out>` and replaces the marker there. |
| `start --source <dir> --out <dir> [--port n]` | at start-up | `prepare`, then runs `<out>/server.js` in the same process. |

`prepare` works in this order:

1. **Read `BASE_PATH`.** A variable in the environment wins, even if it is empty. Otherwise it looks in `.env.production.local`, `.env.local`, `.env.production` and `.env`, the same order Next.js uses in production. It then validates the value with `parseBasePath`.
2. **Copy the build** from `--source` into `--out`, emptying `--out` first. The source stays untouched.
3. **Replace the marker** `/__BASE_PATH__` with the value in every file. `node_modules` is skipped, because packages never contain the marker. The replacement works on bytes, so binary files are safe.
4. **Fix the length prefix** in `.meta` files (see [Pitfall 3](#pitfall-3-a-length-prefix-in-the-prerendered-page)).
5. **Fail loudly:**
   - if no file contained the marker (not built this way, or Next.js changed its output);
   - if any trace of the marker is left, such as an escaped `\/__BASE_PATH__`.
6. **Write the value** to `<out>/.base-path`, for the Docker health check.

The core of the replacement:

```js
for await (const file of buildFiles(out)) {          // skips node_modules
  const content = await readFile(file);
  if (!content.includes(MARKER_TRACE)) continue;     // "__BASE_PATH__"
  const result = replaceAll(content, MARKER, replacement);
  if (result.count > 0 && file.endsWith(".meta")) {
    result.buffer = replaceInMeta(content, value);   // length prefix fix
  }
  if (result.count > 0) await writeFile(file, result.buffer);
  if (result.buffer.includes(MARKER_TRACE)) leftovers.push(file);
}
```

### Step 5: `package.json` scripts

```json
{
  "scripts": {
    "dev": "next dev -p 5656",
    "build": "next build && node scripts/base-path-runtime.mjs assemble",
    "start": "node scripts/base-path-runtime.mjs start --port 5656",
    "test:e2e": "sh scripts/e2e-base-path.sh"
  }
}
```

`start` no longer calls `next start`. Running the raw build directly (`next start` or `node .next/standalone/server.js`) would serve the app under `/__BASE_PATH__`.

### Step 6: `.env` and `.env.example`

Commit a template and keep the real file local:

```dotenv
# .env.example  (copy to .env)
BASE_PATH=/todo
```

```gitignore
# .gitignore
.env*
!.env.example
```

### Step 7: Docker

The image carries the build with markers and the two scripts. It has **no** `ARG` or `ENV` for the base path.

```dockerfile
FROM node:26-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production PORT=5656 HOSTNAME=0.0.0.0
RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs

# The build stays read-only (owned by root); each start copies it to /app/run.
COPY --from=builder /app/.next/standalone ./build
COPY --from=builder /app/scripts/base-path.mjs /app/scripts/base-path-runtime.mjs ./scripts/
RUN mkdir run && chown nextjs:nodejs run

USER nextjs
EXPOSE 5656

# Follows BASE_PATH: start-up writes the value to /app/run/.base-path.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}$(cat /app/run/.base-path)/api/health" >/dev/null || exit 1

CMD ["node", "scripts/base-path-runtime.mjs", "start", "--source", "build", "--out", "run"]
```

Keep `.env` out of the image by listing `.env*` in `.dockerignore`. The value comes in at run time instead. With Compose:

```yaml
services:
  web:
    build: .
    ports:
      - "5656:5656"
    env_file:
      - path: .env
        required: false   # no .env: the app serves at the root
```

## 4. Use it

Set the path in `.env`:

| `BASE_PATH` | App URL |
|---|---|
| `/todo` | `http://localhost:5656/todo` |
| `/apps/todo` | `http://localhost:5656/apps/todo` |
| empty, `/` or not set | `http://localhost:5656/` |

To change it, edit `.env`, then restart. **Nothing is rebuilt.**

| How you run the app | After editing `.env` |
|---|---|
| `pnpm dev` | Stop it, run `pnpm dev` again |
| `pnpm start` (after one `pnpm build`) | Stop it, run `pnpm start` again |
| Docker Compose | `docker compose up -d` (recreates the container from the same image) |
| Plain Docker | `docker run --env-file .env -p 5656:5656 todo-app` (or `-e BASE_PATH=/todo`) |

On every start the first log line confirms the value:

```
[base-path] serving under "/apps/todo" (167 markers in 37 files, 181 ms)
```

Paths outside the base path return **404**. For example, `/` returns 404 while `BASE_PATH=/todo`. An invalid value stops the app before it starts:

```
[base-path] Invalid BASE_PATH "/bad path": use "" for the root, or "/name" or "/name/sub" ...
```

## 5. Rules for app code

| Do | Don't |
|---|---|
| Use `<Link href="/about">`, `router.push("/about")`, `redirect("/about")`. Next.js adds the base path. | Write `/todo` (or any base path) anywhere in code. |
| Wrap hand-built URLs in `withBasePath()`: `fetch`, `Location` headers, URLs inside documents, `next/image` `src`. | Call `fetch("/api/...")` without `withBasePath()`. It goes to the root and gets a 404. |
| Use the base path only by joining strings: `` `${getBasePath()}/x` `` | Branch on the value: `basePath \|\| "/"`, `if (basePath)`, `basePath.length`. See [Pitfall 1](#pitfall-1-the-minifier-folds-the-marker). |
| Need a non-empty result? Append a fixed suffix: `withBasePath("/api")`. | Read `request.nextUrl.basePath` in a route handler. It is always `""` there. See [Pitfall 4](#pitfall-4-route-handlers-cannot-see-the-base-path). |
| Write the marker only in `scripts/base-path.mjs`. | Start production with `next start` or `node server.js` on the raw build. |

## 6. Pitfalls and how they are solved

### Pitfall 1: The minifier folds the marker

At build time the base path is the constant `"/__BASE_PATH__"`. The minifier simplifies expressions on constants before the marker is replaced. For example, `process.env.NEXT_PUBLIC_BASE_PATH ?? ""` became just `` `/__BASE_PATH__${a}` `` in the built code.

So `basePath || "/"` would be folded to `"/__BASE_PATH__"`. At the root it would then become `""`, not `"/"`.

**Solution:** only join the base path with other strings. Never make decisions on its value.

### Pitfall 2: An empty base path where `/` is needed

The OpenAPI `servers[0].url` must not be empty at the root. `withBasePath("/")` gives `/todo/`, and a trailing slash produces `//api/todos` in API tools.

**Solution:** put the fixed `/api` into the server URL, `withBasePath("/api")`, and list paths relative to it (`/todos`, `/todos/{id}`). The URL is `/api` at the root and `/todo/api` otherwise, and the code never branches.

### Pitfall 3: A length prefix in the prerendered page

With Partial Prerendering (`◐` in the build output), Next.js saves the unfinished part of a page in `.next/server/app/index.meta`:

```
"postponed": "2331:[1,{...\"/__BASE_PATH__/_next/...\"...}]<tail>"
```

`2331` counts the characters that follow. A plain replacement makes the text shorter: 11 markers × 4 characters for `/apps/todo`. The count is then wrong.

**Symptom:**
- The server logs `Failed to parse postponed state ... Z_BUF_ERROR`.
- The browser shows React error #419.
- The list is rendered in the browser instead of on the server.

**Solution:** `replaceInMeta()` parses the `.meta` JSON and splits `postponed` with the **old** count. It replaces the markers in each part, then rebuilds the field as `${newPart.length}:${newPart}${tail}`. A unit test and the end-to-end test both cover this.

### Pitfall 4: Route handlers cannot see the base path

Inside a route handler:
- `request.nextUrl.basePath` is `""`, because Next.js builds that request without the config;
- `request.url` has the base path removed.

**Solution:** use `withBasePath()`.

### Pitfall 5: Permissions in the container

The app runs as a non-root user, and `/app` belongs to root. Deleting and recreating `/app/run` therefore fails.

**Solution:** the script empties `/app/run` and leaves the folder itself in place. The build in `/app/build` stays read-only.

### Pitfall 6: A background browser tab looks broken

React reveals streamed content on the next animation frame. Browsers run no animation frames in hidden tabs. A page opened in a background tab, for example by browser automation, can therefore look unhydrated until the tab is shown.

This is not a bug in the app. Bring the tab to the front before testing.

## 7. Check that it works

Unit tests (`pnpm test`):

| Test | Covers |
|---|---|
| `scripts/base-path.test.ts` | Accepted, normalised and rejected `BASE_PATH` values |
| `scripts/base-path-runtime.test.ts` | Replacement, binary files, clean copies, missing or left-over markers, the `.meta` length prefix, `.env` lookup |
| `lib/base-path.test.ts` | `withBasePath()` with and without a base path |
| `app/api/todos/route.test.ts`, `lib/openapi.test.ts` | `Location` header and OpenAPI server URL include the base path |

The end-to-end test (`pnpm test:e2e`, needs Docker) builds the image **once**. It then runs that image with `BASE_PATH` set to `/todo`, empty and `/apps/todo`. For each it checks that:
- the container is healthy;
- the page, the API, the OpenAPI spec and a `/_next/static` script return 200 under the base path;
- `/` and `/api/health` return 404 when a base path is set;
- the `Location` header is prefixed;
- the todo list is rendered on the server;
- no marker is left in the HTML;
- there is no `Failed to parse postponed state` in the logs.

It also confirms that an invalid value stops the container with the validation message.

Quick manual check:

```bash
curl -s -o /dev/null -w "%{http_code}\n" localhost:5656/todo              # 200
curl -s -o /dev/null -w "%{http_code}\n" localhost:5656/todo/api/health   # 200
curl -s -o /dev/null -w "%{http_code}\n" localhost:5656/                  # 404
```

## 8. Limits and risks

- **Not an official Next.js feature.** It depends on Next.js writing the base path as plain text into its build. The approach was verified with Next.js 16.5.1. A future version could store it differently, for example compressed or with new length-prefixed fields. The start script then stops with a clear error instead of serving a broken app. **Run `pnpm test:e2e` after every Next.js upgrade.**
- **Compressed data is not checked.** If Next.js ever stores the marker only inside compressed data, the script cannot see it. Today `resumeDataCache` is empty for this app.
- **Start-up cost.** Each start copies the build (about 37 MB) and rewrites about 37 files, which takes about 0.1–0.2 s.
- **No redirect.** Addresses outside the base path return 404 by design. Add a redirect in a reverse proxy if you need one.
- **Allowed characters.** Only `A–Z a–z 0–9 - _` and `/` between parts are accepted.

## 9. Other approaches

| Approach | Why it was not chosen |
|---|---|
| Read `BASE_PATH` from `.env` at **build** time | Simple and fully supported, but every change needs `next build` and, in Docker, a new image. |
| Run `next build` when the container starts | No Next.js internals involved, but the image has to ship the source and all build dependencies, so it is several times larger than the 300 MB image. Every start runs a full build, which is slow and CPU-heavy. It is still a rebuild, only hidden. |
| A reverse proxy that strips the prefix, without `basePath` | Links and `/_next/` assets still point at the root, so they break behind a proxy that forwards only `/todo`. It also does not use `basePath` at all. |

## File reference

| File | Role |
|---|---|
| `.env.example` | Template for `.env` with `BASE_PATH` |
| `next.config.ts` | Marker in builds, real value in `next dev`; `NEXT_PUBLIC_BASE_PATH` |
| `scripts/base-path.mjs` | The marker and `parseBasePath()` |
| `scripts/base-path-runtime.mjs` | `assemble`, `prepare`, `start` |
| `lib/base-path.ts` | `getBasePath()`, `withBasePath()` |
| `lib/todos/api-client.ts`, `app/api/todos/route.ts`, `lib/openapi.ts` | Hand-built URLs that use `withBasePath()` |
| `Dockerfile`, `compose.yaml` | Read-only build, start script as `CMD`, `.env` through `env_file`, base-path-aware health check |
| `scripts/e2e-base-path.sh` | Docker test: one image, several base paths |
