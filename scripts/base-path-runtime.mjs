// Lets one production build serve under any base path, chosen at start-up.
//
// `next build` bakes the marker "/__BASE_PATH__" in as basePath
// (see next.config.ts). This script copies the build and replaces the marker
// with BASE_PATH from the environment or .env, so changing the base path
// needs only a restart, never a rebuild.
//
//   node scripts/base-path-runtime.mjs assemble
//       After `next build`: copy public/ and .next/static/ into
//       .next/standalone/, which is then a complete, runnable build.
//   node scripts/base-path-runtime.mjs prepare --source <dir> --out <dir>
//       Copy <dir> to <out> and replace the marker there.
//   node scripts/base-path-runtime.mjs start --source <dir> --out <dir> [--port <n>]
//       prepare, then run <out>/server.js in this process.

import { existsSync, readFileSync } from "node:fs";
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs, parseEnv } from "node:util";
import { BASE_PATH_PLACEHOLDER, parseBasePath } from "./base-path.mjs";

const MARKER = Buffer.from(BASE_PATH_PLACEHOLDER);
// Any trace of the marker, including escaped forms such as "\/__BASE_PATH__".
const MARKER_TRACE = Buffer.from(BASE_PATH_PLACEHOLDER.slice(1));

// The same files, in the same order of precedence, as Next.js reads in
// production. A variable already in the environment always wins.
const ENV_FILES = [".env.production.local", ".env.local", ".env.production", ".env"];

/**
 * Read BASE_PATH from `env`, or else from the .env files in `dir`.
 *
 * @param {Record<string, string | undefined>} env
 * @param {string} dir
 * @returns {string} The normalised base path ("" for the root).
 */
export function resolveBasePath(env = process.env, dir = process.cwd()) {
  if (env.BASE_PATH !== undefined) return parseBasePath(env.BASE_PATH);
  for (const name of ENV_FILES) {
    const file = path.join(dir, name);
    if (!existsSync(file)) continue;
    const vars = parseEnv(readFileSync(file, "utf8"));
    if (vars.BASE_PATH !== undefined) return parseBasePath(vars.BASE_PATH);
  }
  return "";
}

/**
 * @param {Buffer} buffer
 * @param {Buffer} from
 * @param {Buffer} to
 */
function replaceAll(buffer, from, to) {
  const parts = [];
  let count = 0;
  let start = 0;
  for (let at = buffer.indexOf(from); at !== -1; at = buffer.indexOf(from, start)) {
    parts.push(buffer.subarray(start, at), to);
    start = at + from.length;
    count += 1;
  }
  parts.push(buffer.subarray(start));
  return { buffer: Buffer.concat(parts), count };
}

/**
 * Partial Prerendering saves the postponed part of a page in its .meta file
 * as "<length>:<postponed><tail>", where <length> counts the characters of
 * <postponed>. That text holds markers, so a plain replacement would leave
 * the count wrong: Next.js would then fail to resume the page ("Failed to
 * parse postponed state") and render it in the browser instead (React
 * error #419). Rewrite the field with the count recomputed.
 *
 * @param {Buffer} content The .meta file (JSON).
 * @param {string} value The base path.
 * @returns {Buffer}
 */
function replaceInMeta(content, value) {
  const meta = JSON.parse(content.toString("utf8"));
  const match =
    typeof meta.postponed === "string" ? /^(\d+):/.exec(meta.postponed) : null;
  if (match) {
    const start = match[0].length;
    const end = start + Number(match[1]);
    const postponed = meta.postponed
      .slice(start, end)
      .replaceAll(BASE_PATH_PLACEHOLDER, value);
    const tail = meta.postponed.slice(end).replaceAll(BASE_PATH_PLACEHOLDER, value);
    meta.postponed = `${postponed.length}:${postponed}${tail}`;
  }
  return replaceAll(Buffer.from(JSON.stringify(meta)), MARKER, Buffer.from(value))
    .buffer;
}

/**
 * Every regular file under `dir`, except installed packages: those come
 * from npm, not from the build, so they never contain the marker.
 *
 * @param {string} dir
 * @returns {AsyncGenerator<string>}
 */
async function* buildFiles(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory() && entry.name !== "node_modules") {
      yield* buildFiles(full);
    } else if (entry.isFile()) {
      yield full;
    }
  }
}

/**
 * Copy the build in `source` to `out` and replace the marker there with the
 * base path. `out` is emptied first, so every start begins from the
 * untouched build. Writes the base path to `<out>/.base-path` for the
 * container health check.
 *
 * @param {{ source: string, out: string, basePath: string }} options
 */
export async function prepare({ source, out, basePath }) {
  const started = performance.now();
  const value = parseBasePath(basePath);

  if (!existsSync(path.join(source, "server.js"))) {
    throw new Error(
      `${source}/server.js not found. Run \`pnpm build\` first: it creates ` +
        `the standalone build this script starts.`,
    );
  }

  // Empty `out` rather than delete it: in the container its parent folder
  // belongs to root, so only the folder's contents may be removed.
  await mkdir(out, { recursive: true });
  for (const entry of await readdir(out)) {
    await rm(path.join(out, entry), { recursive: true, force: true });
  }
  await cp(source, out, { recursive: true, verbatimSymlinks: true });

  const replacement = Buffer.from(value);
  const leftovers = [];
  let files = 0;
  let occurrences = 0;
  for await (const file of buildFiles(out)) {
    const content = await readFile(file);
    if (!content.includes(MARKER_TRACE)) continue;
    const result = replaceAll(content, MARKER, replacement);
    if (result.count > 0 && file.endsWith(".meta")) {
      result.buffer = replaceInMeta(content, value);
    }
    if (result.count > 0) {
      await writeFile(file, result.buffer);
      files += 1;
      occurrences += result.count;
    }
    if (result.buffer.includes(MARKER_TRACE)) {
      leftovers.push(path.relative(out, file));
    }
  }

  if (files === 0) {
    throw new Error(
      `No "${BASE_PATH_PLACEHOLDER}" marker found in ${source}. Rebuild with ` +
        `\`pnpm build\`. If it is still missing, a Next.js upgrade changed ` +
        `the build output: run \`pnpm test:e2e\`.`,
    );
  }
  if (leftovers.length > 0) {
    throw new Error(
      `These files still contain the base path marker in a form this ` +
        `script cannot replace: ${leftovers.join(", ")}. A Next.js upgrade ` +
        `probably changed the build output.`,
    );
  }

  await writeFile(path.join(out, ".base-path"), value);
  return {
    basePath: value,
    files,
    occurrences,
    ms: Math.round(performance.now() - started),
  };
}

/** @param {string} root */
export async function assemble(root = process.cwd()) {
  const standalone = path.join(root, ".next/standalone");
  if (!existsSync(path.join(standalone, "server.js"))) {
    throw new Error(
      `${standalone}/server.js not found. Is \`output: "standalone"\` set in next.config.ts?`,
    );
  }
  // Standalone output leaves these out; the server expects them beside it.
  await cp(path.join(root, ".next/static"), path.join(standalone, ".next/static"), {
    recursive: true,
  });
  if (existsSync(path.join(root, "public"))) {
    await cp(path.join(root, "public"), path.join(standalone, "public"), {
      recursive: true,
    });
  }
}

/** @param {string[]} argv */
async function main(argv) {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      source: { type: "string", default: ".next/standalone" },
      out: { type: "string", default: ".next/runtime" },
      port: { type: "string" },
    },
  });
  const [command] = positionals;

  if (command === "assemble") {
    await assemble();
    console.log("[base-path] standalone build assembled in .next/standalone");
    return;
  }
  if (command !== "prepare" && command !== "start") {
    throw new Error("Usage: base-path-runtime.mjs <assemble|prepare|start> [--source dir] [--out dir] [--port n]");
  }

  const source = path.resolve(values.source);
  const out = path.resolve(values.out);
  const result = await prepare({ source, out, basePath: resolveBasePath() });
  console.log(
    `[base-path] serving under "${result.basePath || "/"}" ` +
      `(${result.occurrences} markers in ${result.files} files, ${result.ms} ms)`,
  );

  if (command === "start") {
    if (values.port) process.env.PORT = values.port;
    // server.js reads PORT and HOSTNAME, changes into its own folder and
    // starts Next.js. Running it in this process keeps signals simple.
    await import(pathToFileURL(path.join(out, "server.js")).href);
  }
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (invokedDirectly) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`[base-path] ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  });
}
