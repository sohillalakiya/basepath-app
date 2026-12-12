import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BASE_PATH_PLACEHOLDER } from "./base-path.mjs";
import { prepare, resolveBasePath } from "./base-path-runtime.mjs";

let dir: string;
let source: string;
let out: string;

const BINARY = Buffer.from([0x00, 0xff, 0x2f, 0x5f, 0x00, 0x80]);

async function write(file: string, content: string | Buffer) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content);
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "base-path-"));
  source = path.join(dir, "build");
  out = path.join(dir, "run");
  await write(
    path.join(source, "server.js"),
    `const c = {"basePath":"${BASE_PATH_PLACEHOLDER}"};`,
  );
  await write(
    path.join(source, ".next/static/chunks/app.js"),
    `fetch("${BASE_PATH_PLACEHOLDER}/api/todos");a("${BASE_PATH_PLACEHOLDER}")`,
  );
  await write(path.join(source, "public/icon.bin"), BINARY);
  await write(
    path.join(source, "node_modules/pkg/index.js"),
    "module.exports = 1;",
  );
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("prepare", () => {
  it("replaces every marker in a fresh copy and leaves the source alone", async () => {
    const result = await prepare({ source, out, basePath: "/apps/todo" });

    expect(result).toMatchObject({ basePath: "/apps/todo", files: 2 });
    expect(result.occurrences).toBe(3);
    expect(await readFile(path.join(out, "server.js"), "utf8")).toBe(
      'const c = {"basePath":"/apps/todo"};',
    );
    expect(
      await readFile(path.join(out, ".next/static/chunks/app.js"), "utf8"),
    ).toBe('fetch("/apps/todo/api/todos");a("/apps/todo")');
    expect(await readFile(path.join(out, "public/icon.bin"))).toEqual(BINARY);
    expect(await readFile(path.join(out, ".base-path"), "utf8")).toBe(
      "/apps/todo",
    );
    expect(await readFile(path.join(source, "server.js"), "utf8")).toContain(
      BASE_PATH_PLACEHOLDER,
    );
  });

  it("serves at the root when the base path is empty", async () => {
    await prepare({ source, out, basePath: "" });

    expect(
      await readFile(path.join(out, ".next/static/chunks/app.js"), "utf8"),
    ).toBe('fetch("/api/todos");a("")');
    expect(await readFile(path.join(out, ".base-path"), "utf8")).toBe("");
  });

  it("starts from a clean copy on every run", async () => {
    await prepare({ source, out, basePath: "/one" });
    await write(path.join(out, "stale.txt"), "left over");
    await prepare({ source, out, basePath: "/two" });

    expect(await readFile(path.join(out, "server.js"), "utf8")).toContain(
      '"/two"',
    );
    await expect(readFile(path.join(out, "stale.txt"))).rejects.toThrow();
  });

  it("keeps the length prefix of a prerendered page's postponed state valid", async () => {
    // Partial Prerendering stores "<length>:<postponed><tail>" in .meta files.
    const postponed = `[1,{"src":"${BASE_PATH_PLACEHOLDER}/_next/a.js","b":"${BASE_PATH_PLACEHOLDER}"}]`;
    const tail = "TAIL";
    await write(
      path.join(source, ".next/server/app/index.meta"),
      JSON.stringify({
        status: 200,
        postponed: `${postponed.length}:${postponed}${tail}`,
      }),
    );

    await prepare({ source, out, basePath: "/todo" });

    const meta = JSON.parse(
      await readFile(path.join(out, ".next/server/app/index.meta"), "utf8"),
    );
    const expected = postponed.replaceAll(BASE_PATH_PLACEHOLDER, "/todo");
    expect(meta.postponed).toBe(`${expected.length}:${expected}${tail}`);
    expect(meta.status).toBe(200);
  });

  it("validates the base path", async () => {
    await expect(prepare({ source, out, basePath: "/a b" })).rejects.toThrow(
      /Invalid BASE_PATH/,
    );
  });

  it("fails when the build has no marker", async () => {
    await write(path.join(source, "server.js"), "const c = {};");
    await write(path.join(source, ".next/static/chunks/app.js"), "x");

    await expect(prepare({ source, out, basePath: "/todo" })).rejects.toThrow(
      /No "\/__BASE_PATH__" marker/,
    );
  });

  it("fails when a marker survives in another form", async () => {
    await write(
      path.join(source, "server.js"),
      `"${BASE_PATH_PLACEHOLDER}" "%2F__BASE_PATH__"`,
    );

    await expect(prepare({ source, out, basePath: "/todo" })).rejects.toThrow(
      /still contain/,
    );
  });

  it("fails when the source is not a standalone build", async () => {
    await expect(
      prepare({ source: path.join(dir, "missing"), out, basePath: "" }),
    ).rejects.toThrow(/pnpm build/);
  });
});

describe("resolveBasePath", () => {
  it("prefers the environment, even when it is empty", async () => {
    await writeFile(path.join(dir, ".env"), "BASE_PATH=/from-file\n");

    expect(resolveBasePath({ BASE_PATH: "/from-env" }, dir)).toBe("/from-env");
    expect(resolveBasePath({ BASE_PATH: "" }, dir)).toBe("");
  });

  it("falls back to .env files in Next.js production order", async () => {
    await writeFile(path.join(dir, ".env"), "BASE_PATH=/from-env-file\n");
    expect(resolveBasePath({}, dir)).toBe("/from-env-file");

    await writeFile(path.join(dir, ".env.local"), "BASE_PATH=/from-local\n");
    expect(resolveBasePath({}, dir)).toBe("/from-local");
  });

  it("is empty when nothing sets it", () => {
    expect(resolveBasePath({}, dir)).toBe("");
  });
});
