import { describe, expect, it } from "vitest";
import { BASE_PATH_PLACEHOLDER, parseBasePath } from "./base-path.mjs";

describe("parseBasePath", () => {
  it.each([
    [undefined, ""],
    ["", ""],
    ["   ", ""],
    ["/", ""],
    ["/todo", "/todo"],
    ["/todo/", "/todo"],
    [" /todo ", "/todo"],
    ["/apps/todo", "/apps/todo"],
    ["/my-app_2", "/my-app_2"],
  ])("accepts %j as %j", (input, expected) => {
    expect(parseBasePath(input)).toBe(expected);
  });

  it.each([
    "todo",
    "//",
    "/todo//",
    "/to do",
    "/todo.v1",
    "/..",
    "/todo?x=1",
    "/todo#x",
    '/to"do',
    "/<script>",
    "/todo%20x",
    `/${"a".repeat(101)}`,
  ])("rejects %j", (input) => {
    expect(() => parseBasePath(input)).toThrow(/Invalid BASE_PATH/);
  });

  it("rejects the build placeholder itself", () => {
    expect(() => parseBasePath(BASE_PATH_PLACEHOLDER)).toThrow(
      /Invalid BASE_PATH/,
    );
  });
});
