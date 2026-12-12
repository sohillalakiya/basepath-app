import { describe, expect, it } from "vitest";
import {
  createTodoSchema,
  listQuerySchema,
  updateTodoSchema,
} from "./schema";

describe("createTodoSchema", () => {
  it("trims the title", () => {
    const parsed = createTodoSchema.parse({ title: "  Buy milk  " });
    expect(parsed.title).toBe("Buy milk");
  });

  it("rejects an empty or whitespace-only title", () => {
    expect(createTodoSchema.safeParse({ title: "" }).success).toBe(false);
    expect(createTodoSchema.safeParse({ title: "   " }).success).toBe(false);
  });

  it("rejects a title over 200 characters", () => {
    const title = "a".repeat(201);
    expect(createTodoSchema.safeParse({ title }).success).toBe(false);
  });

  it("rejects a description over 1000 characters", () => {
    const description = "a".repeat(1001);
    expect(
      createTodoSchema.safeParse({ title: "ok", description }).success,
    ).toBe(false);
  });

  it("rejects unknown keys", () => {
    expect(
      createTodoSchema.safeParse({ title: "ok", completed: true }).success,
    ).toBe(false);
  });

  it("turns an empty description into undefined", () => {
    const parsed = createTodoSchema.parse({ title: "ok", description: "  " });
    expect(parsed.description).toBeUndefined();
  });
});

describe("updateTodoSchema", () => {
  it("accepts a partial patch", () => {
    expect(updateTodoSchema.parse({ completed: true })).toEqual({
      completed: true,
    });
  });

  it("rejects an empty patch", () => {
    expect(updateTodoSchema.safeParse({}).success).toBe(false);
  });

  it("rejects unknown keys", () => {
    expect(updateTodoSchema.safeParse({ id: "x" }).success).toBe(false);
  });

  it("allows clearing the description with an empty string", () => {
    expect(updateTodoSchema.parse({ description: "" })).toEqual({
      description: "",
    });
  });
});

describe("listQuerySchema", () => {
  it("applies defaults", () => {
    expect(listQuerySchema.parse({})).toEqual({
      status: "all",
      q: "",
      sort: "createdAt",
      order: "desc",
    });
  });

  it("rejects an unknown status", () => {
    expect(listQuerySchema.safeParse({ status: "done" }).success).toBe(false);
  });
});
