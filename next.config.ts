import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { BASE_PATH_PLACEHOLDER, parseBasePath } from "./scripts/base-path.mjs";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

export default function nextConfig(phase: string): NextConfig {
  // BASE_PATH comes from .env (or the environment) and is never hard-coded.
  // - `next dev` uses it directly: restart `pnpm dev` after changing it.
  // - Every other phase bakes in a marker. The start script
  //   (scripts/base-path-runtime.mjs) replaces the marker with BASE_PATH,
  //   so one build serves under any base path without a rebuild.
  const basePath =
    phase === PHASE_DEVELOPMENT_SERVER
      ? parseBasePath(process.env.BASE_PATH)
      : BASE_PATH_PLACEHOLDER;

  return {
    /* config options here */
    basePath,
    // For code that builds URLs itself (lib/base-path.ts).
    env: { NEXT_PUBLIC_BASE_PATH: basePath },
    // Self-contained server bundle (.next/standalone) for the Docker image.
    output: "standalone",
    poweredByHeader: false,
    cacheComponents: true,
    partialPrefetching: true,
    turbopack: {
      rules: {
        "*.css": {
          loaders: ["@tailwindcss/turbopack"],
          as: "*.css",
        },
      },
    },
    async headers() {
      // basePath: false, so responses outside the base path (404s) get them too.
      return [
        { source: "/:path*", basePath: false, headers: securityHeaders },
      ];
    },
  };
}
