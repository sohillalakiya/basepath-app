import { afterEach, describe, expect, it, vi } from "vitest";
import { getBasePath, withBasePath } from "./base-path";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("withBasePath", () => {
  it("returns the path unchanged when no base path is set", () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "");
    expect(getBasePath()).toBe("");
    expect(withBasePath("/api/todos")).toBe("/api/todos");
  });

  it("prefixes the path with the base path", () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/todo");
    expect(getBasePath()).toBe("/todo");
    expect(withBasePath("/api/todos?status=completed")).toBe(
      "/todo/api/todos?status=completed",
    );
  });
});
