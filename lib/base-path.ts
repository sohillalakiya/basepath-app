// The app's base path: "" at the root, otherwise e.g. "/todo".
//
// It comes from BASE_PATH in .env. `pnpm dev` reads it directly. A production
// build inlines a marker instead, and the start script
// (scripts/base-path-runtime.mjs) replaces the marker, so changing BASE_PATH
// needs only a restart.
//
// Use the value only by concatenation. Never branch on it
// (`basePath || "/"`, `if (basePath)`): at build time it is the marker, and
// the minifier may fold such expressions before the marker is replaced.

/** The base path, for example "/todo", or "" at the root. */
export function getBasePath(): string {
  return process.env.NEXT_PUBLIC_BASE_PATH ?? "";
}

/**
 * Prefix an app path such as "/api/todos" with the base path.
 *
 * `<Link>`, the router and `redirect()` add the base path themselves.
 * Plain `fetch()` calls, response headers and hand-built URLs do not.
 */
export function withBasePath(path: `/${string}`): string {
  return `${getBasePath()}${path}`;
}
