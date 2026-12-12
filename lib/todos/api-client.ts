import { withBasePath } from "@/lib/base-path";
import type { ApiErrorBody } from "@/lib/http";
import type { Todo, TodoCounts } from "./types";

/** An error returned by the todo API, carrying its status and error code. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(
  path: `/${string}`,
  init?: RequestInit,
): Promise<T> {
  // fetch() does not add the base path by itself, unlike <Link>.
  const res = await fetch(withBasePath(path), {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
    cache: "no-store",
  });

  if (!res.ok) {
    let code = "http_error";
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as ApiErrorBody;
      code = body.error.code;
      message = body.error.message;
    } catch {
      // Not a JSON error body: keep the generic message.
    }
    throw new ApiError(res.status, code, message);
  }

  return (res.status === 204 ? undefined : await res.json()) as T;
}

export type NewTodo = { title: string; description?: string };
export type TodoPatch = Partial<Pick<Todo, "title" | "description" | "completed">>;

export const todoApi = {
  list: () => request<{ data: Todo[]; meta: TodoCounts }>("/api/todos"),
  create: (input: NewTodo) =>
    request<Todo>("/api/todos", { method: "POST", body: JSON.stringify(input) }),
  update: (id: string, patch: TodoPatch) =>
    request<Todo>(`/api/todos/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  remove: (id: string) =>
    request<void>(`/api/todos/${encodeURIComponent(id)}`, { method: "DELETE" }),
  clearCompleted: () =>
    request<{ deleted: number }>("/api/todos?status=completed", {
      method: "DELETE",
    }),
};
