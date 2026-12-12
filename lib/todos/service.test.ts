import { beforeEach, describe, expect, it } from "vitest";
import {
  clearCompleted,
  counts,
  createTodo,
  deleteTodo,
  getTodo,
  listTodos,
  MAX_TODOS,
  TodoLimitError,
  updateTodo,
} from "./service";
import { resetStore } from "./store";

const defaults = {
  status: "all",
  q: "",
  sort: "createdAt",
  order: "desc",
} as const;

beforeEach(() => {
  resetStore();
});

describe("todo service", () => {
  it("creates a todo with server-set fields", () => {
    const todo = createTodo({ title: "Write plan" });
    expect(todo.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(todo.completed).toBe(false);
    expect(todo.createdAt).toBe(todo.updatedAt);
    expect(getTodo(todo.id)).toEqual(todo);
  });

  it("returns undefined for a missing id", () => {
    expect(getTodo("missing")).toBeUndefined();
    expect(updateTodo("missing", { completed: true })).toBeUndefined();
    expect(deleteTodo("missing")).toBe(false);
  });

  it("updates fields and bumps updatedAt", async () => {
    const todo = createTodo({ title: "Old" });
    await new Promise((r) => setTimeout(r, 2));
    const updated = updateTodo(todo.id, { title: "New", completed: true });
    expect(updated?.title).toBe("New");
    expect(updated?.completed).toBe(true);
    expect(updated!.updatedAt > todo.updatedAt).toBe(true);
  });

  it("clears the description when patched with an empty string", () => {
    const todo = createTodo({ title: "t", description: "d" });
    const updated = updateTodo(todo.id, { description: "" });
    expect(updated?.description).toBeUndefined();
  });

  it("deletes a todo", () => {
    const todo = createTodo({ title: "Gone" });
    expect(deleteTodo(todo.id)).toBe(true);
    expect(getTodo(todo.id)).toBeUndefined();
  });

  it("filters by status and counts", () => {
    const a = createTodo({ title: "a" });
    createTodo({ title: "b" });
    updateTodo(a.id, { completed: true });

    expect(listTodos({ ...defaults, status: "active" })).toHaveLength(1);
    expect(listTodos({ ...defaults, status: "completed" })).toHaveLength(1);
    expect(counts()).toEqual({ total: 2, active: 1, completed: 1 });
  });

  it("searches title and description, case-insensitive", () => {
    createTodo({ title: "Buy MILK" });
    createTodo({ title: "Call mom", description: "about the milk" });
    createTodo({ title: "Other" });
    expect(listTodos({ ...defaults, q: "milk" })).toHaveLength(2);
  });

  it("sorts by title", () => {
    createTodo({ title: "b" });
    createTodo({ title: "a" });
    createTodo({ title: "c" });
    const titles = listTodos({ ...defaults, sort: "title", order: "asc" }).map(
      (t) => t.title,
    );
    expect(titles).toEqual(["a", "b", "c"]);
  });

  it("sorts by status with active first in asc order", () => {
    const done = createTodo({ title: "done" });
    createTodo({ title: "open" });
    updateTodo(done.id, { completed: true });
    const list = listTodos({ ...defaults, sort: "status", order: "asc" });
    expect(list.map((t) => t.completed)).toEqual([false, true]);
  });

  it("sorts by creation time, newest first by default", () => {
    const first = createTodo({ title: "first" });
    const second = createTodo({ title: "second" });
    expect(listTodos(defaults).map((t) => t.id)).toEqual([
      second.id,
      first.id,
    ]);
  });

  it("clears completed todos", () => {
    const a = createTodo({ title: "a" });
    const b = createTodo({ title: "b" });
    createTodo({ title: "c" });
    updateTodo(a.id, { completed: true });
    updateTodo(b.id, { completed: true });
    expect(clearCompleted()).toBe(2);
    expect(counts()).toEqual({ total: 1, active: 1, completed: 0 });
  });

  it("refuses to create past the limit", () => {
    for (let i = 0; i < MAX_TODOS; i++) createTodo({ title: `t${i}` });
    expect(() => createTodo({ title: "one too many" })).toThrow(
      TodoLimitError,
    );
  });
});
