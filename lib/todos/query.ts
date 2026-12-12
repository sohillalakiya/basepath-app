import type { SortOrder, Todo, TodoCounts, TodoSort, TodoStatus } from "./types";

export type TodoQuery = {
  status: TodoStatus;
  q: string;
  sort: TodoSort;
  order: SortOrder;
};

export const DEFAULT_QUERY: TodoQuery = {
  status: "all",
  q: "",
  sort: "createdAt",
  order: "desc",
};

function compare(a: Todo, b: Todo, sort: TodoSort): number {
  switch (sort) {
    case "title":
      return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
    case "status":
      // Active (false) before completed (true); newest first within a group.
      return (
        Number(a.completed) - Number(b.completed) ||
        b.createdAt.localeCompare(a.createdAt)
      );
    case "createdAt":
      return a.createdAt.localeCompare(b.createdAt);
  }
}

/**
 * Filters, searches and sorts a list of todos. Pure: shared by the API
 * service and the client UI so both order and match items the same way.
 */
export function applyQuery(todos: readonly Todo[], query: TodoQuery): Todo[] {
  const needle = query.q.trim().toLowerCase();
  const direction = query.order === "asc" ? 1 : -1;

  return todos
    .filter((todo) => {
      if (query.status === "active" && todo.completed) return false;
      if (query.status === "completed" && !todo.completed) return false;
      if (!needle) return true;
      return (
        todo.title.toLowerCase().includes(needle) ||
        (todo.description?.toLowerCase().includes(needle) ?? false)
      );
    })
    .sort((a, b) => direction * compare(a, b, query.sort));
}

export function countTodos(todos: Iterable<Todo>): TodoCounts {
  let total = 0;
  let completed = 0;
  for (const todo of todos) {
    total++;
    if (todo.completed) completed++;
  }
  return { total, active: total - completed, completed };
}
