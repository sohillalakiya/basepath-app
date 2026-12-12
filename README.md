<div align="center">

# Next.js Runtime Base Path

**One build, any base path.**<br/>
A to-do app showing that a Next.js `basePath` can come from `.env`<br/>
and change with a restart, without a rebuild.

[![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Vitest](https://img.shields.io/badge/tested_with-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)
[![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)](#run-with-docker)
[![pnpm](https://img.shields.io/badge/pnpm-12-F69220?logo=pnpm&logoColor=white)](https://pnpm.io)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshot-dark.png">
  <img alt="The Todos app served under /todo: a task list with filters, search and sorting" src="docs/images/screenshot-light.png" width="720">
</picture>

</div>

## Contents

- [Why](#why)
- [Features](#features)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [How it works](#how-it-works)
- [API](#api)
- [Scripts](#scripts)
- [Project structure](#project-structure)
- [Testing](#testing)
- [Security](#security)
- [Limitations](#limitations)
- [Troubleshooting](#troubleshooting)
- [Documentation](#documentation)
- [Contributing](#contributing)

## Why

Next.js writes `basePath` into the build: the server config, the routing rules, the prerendered HTML and the browser JavaScript. Its documentation says the value *"cannot be changed without re-building"*. So every sub-path normally needs its own build, and every deployment its own Docker image.

This project builds **once** and decides the base path **at start-up**:

```dotenv
# .env
BASE_PATH=/todo        # → http://localhost:5656/todo
```

To move the app, edit `.env` and restart it. The code, the Dockerfile and the image stay the same.

## Features

**Runtime base path**

- The base path is set in one place: `BASE_PATH` in `.env`. It is never hard-coded.
- Changing it needs only a restart: `pnpm dev`, `pnpm start` or `docker compose up -d`. No rebuild.
- The same Docker image serves `/todo`, `/apps/todo` or the root.
- An invalid value stops the app at start-up with a clear message.
- An end-to-end test runs one image under three base paths.

**To-do app**

- REST API with zod validation, consistent JSON errors and an OpenAPI 3.0 spec.
- Add, edit (double-click), complete and delete todos. Deletes can be undone.
- Filter by All / Active / Completed, search, and sort in five ways.
- Optimistic updates that roll back with an error toast if the server rejects them.
- Light / Dark / System theme with no flash on load.
- Keyboard shortcuts.
- Production Docker image: multi-stage, non-root, read-only build, health check.

<details>
<summary>Keyboard shortcuts</summary>

| Key | Where | Action |
|---|---|---|
| `/` | anywhere outside a text field | Focus search |
| `Esc` | search box | Clear search |
| `Enter` | new todo title | Add the todo |
| `Enter` | edit title | Save |
| `Ctrl`/`Cmd` + `Enter` | a details box | Submit |
| `Esc` | edit form | Cancel editing |

</details>

## Quick start

### Prerequisites

- [Node.js](https://nodejs.org) 26.
- [pnpm](https://pnpm.io) 12.25.1. Corepack no longer ships with Node 25 and later, so install it with `npm install -g pnpm@12.25.1`.
- For containers: Docker with BuildKit, and Docker Compose 2.24 or later.

### Run with Docker

```bash
cp .env.example .env            # sets BASE_PATH=/todo
docker compose up --build -d    # build once and start
```

Open **http://localhost:5656/todo**. `docker compose ps` shows `healthy` after a few seconds.

To move the app, edit `.env`, for example `BASE_PATH=/apps/todo`, then run:

```bash
docker compose up -d            # same image, new base path
```

<details>
<summary>Plain Docker</summary>

```bash
docker build -t todo-app .
docker run --rm --init -p 5656:5656 --env-file .env todo-app
# or: docker run --rm --init -p 5656:5656 -e BASE_PATH=/todo todo-app
```

</details>

### Run locally

```bash
pnpm install
cp .env.example .env
pnpm dev                        # http://localhost:5656/todo
```

Production build:

```bash
pnpm build                      # once
pnpm start                      # http://localhost:5656/todo
```

## Configuration

| Setting | Where | Default |
|---|---|---|
| **Base path** | `BASE_PATH` in `.env` (template: `.env.example`) | `/todo` in the template; the root when not set |
| Port (local) | `dev` and `start` scripts in `package.json` | `5656` |
| Port (container) | `PORT` and `EXPOSE` in the `Dockerfile` | `5656` |
| Bind address (container) | `HOSTNAME` in the `Dockerfile` | `0.0.0.0` |
| Max todos | `MAX_TODOS` in `lib/todos/service.ts` | `500` |
| Max request body | `MAX_BODY_CHARS` in `lib/http.ts` | 16 KB |
| Title / description / search length | `lib/todos/limits.ts` | 200 / 1000 / 200 characters |

### Base path values

| `BASE_PATH` | App URL |
|---|---|
| `/todo` | `http://localhost:5656/todo` |
| `/apps/todo` | `http://localhost:5656/apps/todo` |
| empty, `/`, or not set | `http://localhost:5656/` |

- Each part may use only letters, digits, `-` and `_`. A trailing `/` is removed.
- Pages, `/_next/` assets and the API all move under the base path, for example `/todo/api/todos`.
- Addresses outside the base path return **404**. There is no redirect.
- `pnpm start` reads `BASE_PATH` from the environment first, then from `.env.production.local`, `.env.local`, `.env.production` and `.env`, the same order Next.js uses.

### Changing the base path

| How you run it | After editing `.env` |
|---|---|
| `pnpm dev` | Stop it and run `pnpm dev` again |
| `pnpm start` | Stop it and run `pnpm start` again |
| Docker Compose | `docker compose up -d` (recreates the container, no `--build`) |
| Plain Docker | Stop the container and `docker run` it again with `--env-file .env` |

### Changing the port

- **Different host port:** change only the left side of the mapping, for example `-p 8080:5656`, or `"8080:5656"` in `compose.yaml`.
- **Different app port:** update the `dev` and `start` scripts in `package.json`, `PORT` and `EXPOSE` in the `Dockerfile` (the `HEALTHCHECK` reads `PORT`), and the mapping in `compose.yaml`.

## How it works

```mermaid
flowchart LR
  A["next build<br/>basePath = /__BASE_PATH__"] --> B[".next/standalone<br/>build with markers"]
  B -->|"every start"| C["start script<br/>reads BASE_PATH"]
  C --> D["fresh copy<br/>markers → /todo"]
  D --> E["Next.js server<br/>http://host/todo"]
```

1. **Build once with a marker.** `next.config.ts` sets `basePath` to the marker `/__BASE_PATH__`. The build never reads `BASE_PATH`.
2. **Fill it in at start-up.** `scripts/base-path-runtime.mjs` validates `BASE_PATH`, copies the build and replaces every marker. In this app that is about 170 markers in 37 files, in under 200 ms.
3. **Fix length-prefixed data.** Partial Prerendering stores page state with a character count. The script recomputes it, so the page still renders on the server.
4. **Fail loudly.** If a marker is missing or cannot be replaced, the app does not start.
5. **Development is direct.** `pnpm dev` reads `BASE_PATH` from `.env` and uses it as is.

`<Link>` and the router add the base path themselves. Hand-built URLs (`fetch` calls, the `Location` header, the OpenAPI server URL) use `withBasePath()` from `lib/base-path.ts`.

📖 The full guide, with code for each step and six pitfalls solved along the way: **[docs/runtime-base-path.md](docs/runtime-base-path.md)**.

## API

All paths are relative to the base path. With `BASE_PATH=/todo`, `/api/todos` is `http://localhost:5656/todo/api/todos`.

| Method | Path | Description |
|---|---|---|
| GET | `/api/todos` | List todos (`status`, `q`, `sort`, `order`) with counts |
| POST | `/api/todos` | Create a todo |
| DELETE | `/api/todos?status=completed` | Clear completed todos |
| GET | `/api/todos/:id` | Get one todo |
| PATCH | `/api/todos/:id` | Update title, description or completed |
| DELETE | `/api/todos/:id` | Delete one todo |
| GET | `/api/health` | Health check |
| GET | `/api/openapi.json` | OpenAPI 3.0 spec |

```bash
curl -X POST localhost:5656/todo/api/todos \
  -H 'content-type: application/json' \
  -d '{"title":"Buy milk"}'
```

📖 The full reference, with the Todo object, query options, error codes and examples: **[docs/api.md](docs/api.md)**.

## Scripts

| Command | Does |
|---|---|
| `pnpm dev` | Development server on port 5656, under `BASE_PATH` |
| `pnpm build` | Production build (standalone, with the base path marker) |
| `pnpm start` | Fill in `BASE_PATH` and start the production server on port 5656 |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | Generate Next.js route types, then `tsc --noEmit` |
| `pnpm test` | Unit and route tests (Vitest) |
| `pnpm test:e2e` | Docker: build the image once, run it under `/todo`, `/` and `/apps/todo` |

## Project structure

```
app/
  api/                      REST API: todos, health, openapi.json
  page.tsx, layout.tsx      home page, fonts, theme script
components/
  todos/                    board, loader, form, item, toolbar, states
  theme/                    theme menu and hooks
  ui/                       shadcn/ui components
lib/
  base-path.ts              getBasePath(), withBasePath()
  todos/                    schema, service, store, query, api client, types
  http.ts, openapi.ts       error responses, OpenAPI document
scripts/
  base-path.mjs             BASE_PATH validation and the build marker
  base-path-runtime.mjs     assemble the build, replace the marker, start the server
  e2e-base-path.sh          Docker end-to-end test
docs/                       guides and reference
.env.example                template for .env
Dockerfile, compose.yaml    container build and run
```

Tests sit next to the code they cover (`*.test.ts`).

## Testing

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm test:e2e      # needs Docker and curl
```

| Test | Covers |
|---|---|
| `lib/todos/schema.test.ts` | Trimming, length limits, unknown fields, empty PATCH, query defaults |
| `lib/todos/service.test.ts` | CRUD, filter, search, sort, counts, clear completed, the 500-todo limit |
| `app/api/todos/route.test.ts` | Status codes and error bodies for every handler; `Location` includes the base path |
| `lib/openapi.test.ts` | Every route is in the spec; schemas come from zod; server URL follows the base path |
| `lib/base-path.test.ts` | `withBasePath()` with and without a base path |
| `scripts/base-path.test.ts` | Accepted, normalised and rejected `BASE_PATH` values |
| `scripts/base-path-runtime.test.ts` | Marker replacement, `.meta` length prefix, clean copies, missing markers, `.env` lookup |
| `scripts/e2e-base-path.sh` | The real image under three base paths and one invalid value |

## Security

- Every request body and query is validated with strict zod schemas and length limits.
- Bodies over 16 KB are rejected, and the store is capped at 500 todos.
- `BASE_PATH` must match a strict pattern before it is written into the build, so it cannot break scripts or inject markup.
- React escapes all todo text.
- Every response, including 404s outside the base path, sends `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY` and a restrictive `Permissions-Policy`. `X-Powered-By` is off.
- The container runs as a non-root user with all capabilities dropped. The build is read-only, and only `/app/run` is writable.

> [!WARNING]
> **There is no authentication.** Anyone who can reach the port can read, change and delete every todo. Do not expose the app to the internet as it is. Put it behind a reverse proxy with authentication, or add user accounts first.

## Limitations

- **The runtime base path relies on Next.js build internals.** It is not an official Next.js feature. It is verified with Next.js 16.5.1. If a future version stores the base path differently, the app refuses to start rather than serve a broken page. Run `pnpm test:e2e` after every upgrade.
- **Data lives in memory.** Restarting the server or container empties the list.
- **Run one instance only.** Each process has its own store.
- **No redirect to the base path.** Addresses outside it return 404.
- **Undo makes a new todo**, with a new `id` and `createdAt`.
- **Last write wins.** Concurrent edits are not detected.
- **No live updates.** Other people's changes appear when you return to the tab or reload.

## Troubleshooting

<details>
<summary>Common problems and fixes</summary>

| Symptom | Fix |
|---|---|
| `404` at `http://localhost:5656/` | Expected when `BASE_PATH` is set. Open `http://localhost:5656<BASE_PATH>`. |
| A changed `BASE_PATH` has no effect | Restart. `pnpm dev` and `pnpm start` read it only at start-up. With Compose, run `docker compose up -d`. |
| `[base-path] Invalid BASE_PATH ...` and the app exits | Use `/name` or `/name/sub` (letters, digits, `-`, `_`), or leave it empty for the root. |
| `[base-path] ... server.js not found` | Run `pnpm build` once before `pnpm start`. |
| `[base-path] No "/__BASE_PATH__" marker found` | Rebuild with `pnpm build`. If it persists, a Next.js upgrade changed the build output: run `pnpm test:e2e`. |
| The container stays `unhealthy` | Check `docker compose logs web`. The health check calls `http://127.0.0.1:$PORT<BASE_PATH>/api/health` inside the container. |
| `EADDRINUSE` or `port is already allocated` on 5656 | Stop whatever uses the port, or map another host port. |
| The list is empty after a restart | Expected: storage is in memory. |
| `docker build` fails on `--mount=type=cache` | Turn on BuildKit (`DOCKER_BUILDKIT=1`) or upgrade Docker. |
| `pnpm: command not found` | `npm install -g pnpm@12.25.1` |
| The list does not respond to clicks in a tab opened by browser automation | The tab is in the background, so React has not revealed the streamed content yet. Bring the tab to the front. |

</details>

## Documentation

| Document | What it covers |
|---|---|
| [docs/runtime-base-path.md](docs/runtime-base-path.md) | Step-by-step guide: change the Next.js base path without rebuilding |
| [docs/api.md](docs/api.md) | REST API reference: Todo object, endpoints, errors, examples |
| [docs/architecture.md](docs/architecture.md) | Request flow, rendering, UI, theme and the Docker image |
| [AGENTS.md](AGENTS.md) | Rules for contributors and coding agents |

## Contributing

1. Copy `.env.example` to `.env` and run `pnpm install`.
2. Make your change, keeping to the rules in [AGENTS.md](AGENTS.md). In particular, never hard-code the base path; use `withBasePath()` for hand-built URLs.
3. Before opening a pull request, run:

   ```bash
   pnpm lint && pnpm typecheck && pnpm test && pnpm build
   ```

4. If you changed URLs, the build, the Dockerfile or the Next.js version, also run `pnpm test:e2e`.
