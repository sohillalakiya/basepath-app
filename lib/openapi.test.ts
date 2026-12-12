import { afterEach, describe, expect, it, vi } from "vitest";
import { openApiDocument } from "./openapi";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("openApiDocument", () => {
  it("documents every API route and method", () => {
    const ops = Object.entries(openApiDocument.paths).flatMap(([path, item]) =>
      Object.keys(item)
        .filter((key) => key !== "parameters")
        .map((method) => `${method.toUpperCase()} ${path}`),
    );
    expect(ops.sort()).toEqual(
      [
        "DELETE /todos",
        "DELETE /todos/{id}",
        "GET /health",
        "GET /todos",
        "GET /todos/{id}",
        "PATCH /todos/{id}",
        "POST /todos",
      ].sort(),
    );
  });

  it("derives request bodies from the zod schemas", () => {
    const create =
      openApiDocument.paths["/todos"].post.requestBody.content[
        "application/json"
      ].schema;
    expect(create).toMatchObject({
      type: "object",
      required: ["title"],
      additionalProperties: false,
      properties: { title: { minLength: 1, maxLength: 200 } },
    });
  });

  it("puts the API under the base path through its server URL", async () => {
    expect(openApiDocument.servers).toEqual([{ url: "/api" }]);

    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/todo");
    const { openApiDocument: underTodo } = await import("./openapi");
    expect(underTodo.servers).toEqual([{ url: "/todo/api" }]);
  });
});
