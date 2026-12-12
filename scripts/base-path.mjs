// Shared by next.config.ts, scripts/base-path-runtime.mjs and the tests.
// Plain JavaScript (with JSDoc types) so Node can run it without a build step.

/**
 * A production build uses this marker as its basePath. At start-up,
 * scripts/base-path-runtime.mjs replaces it with BASE_PATH from the
 * environment or .env, so the same build can serve under any base path.
 * Do not write this string anywhere else in the code.
 */
export const BASE_PATH_PLACEHOLDER = "/__BASE_PATH__";

const MAX_LENGTH = 100;
const SEGMENT = /^[A-Za-z0-9_-]+$/;

/**
 * Validate and normalise a BASE_PATH value.
 *
 * - Empty, blank or "/" means the app is served at the root ("").
 * - Otherwise "/segment" or "/a/b": each segment uses only letters, digits,
 *   "-" and "_". One trailing "/" is removed.
 *
 * The value ends up in JS, JSON, HTML and a routing regex, so anything
 * outside that character set is rejected rather than escaped.
 *
 * @param {string | undefined} value
 * @returns {string} "" or a path such as "/todo"
 */
export function parseBasePath(value) {
  const raw = (value ?? "").trim();
  if (raw === "" || raw === "/") return "";

  const path = raw.endsWith("/") ? raw.slice(0, -1) : raw;
  const segments = path.split("/").slice(1);
  const valid =
    path.startsWith("/") &&
    path.length <= MAX_LENGTH &&
    segments.every((segment) => SEGMENT.test(segment)) &&
    !path.includes(BASE_PATH_PLACEHOLDER.slice(1));

  if (!valid) {
    throw new Error(
      `Invalid BASE_PATH ${JSON.stringify(value)}: use "" for the root, or ` +
        `"/name" or "/name/sub" where each part has only letters, digits, ` +
        `"-" and "_" (at most ${MAX_LENGTH} characters).`,
    );
  }
  return path;
}
