import { applyQuery, countTodos } from "./query";
import type { CreateTodoInput, ListQuery, UpdateTodoInput } from "./schema";
import { getStore } from "./store";
import type { Todo, TodoCounts } from "./types";

/** Upper bound on stored todos, so the in-memory store cannot grow without limit. */
export const MAX_TODOS = 500;

export class TodoLimitError extends Error {
  constructor() {
    super(`The list is full (maximum ${MAX_TODOS} todos)`);
    this.name = "TodoLimitError";
  }
}

// Returned objects are copies, so callers cannot mutate the store directly.
const copy = (todo: Todo): Todo => ({ ...todo });

// Strictly increasing timestamps keep createdAt ordering stable even when
// several todos are created within the same millisecond.
let lastTimestamp = 0;
function nowIso(): string {
  const now = Math.max(Date.now(), lastTimestamp + 1);
  lastTimestamp = now;
  return new Date(now).toISOString();
}

export function listTodos(query: ListQuery): Todo[] {
  return applyQuery([...getStore().values()], query).map(copy);
}

export function counts(): TodoCounts {
  return countTodos(getStore().values());
}

export function getTodo(id: string): Todo | undefined {
  const todo = getStore().get(id);
  return todo && copy(todo);
}

export function createTodo(input: CreateTodoInput): Todo {
  const store = getStore();
  if (store.size >= MAX_TODOS) throw new TodoLimitError();

  const timestamp = nowIso();
  const todo: Todo = {
    id: crypto.randomUUID(),
    title: input.title,
    ...(input.description ? { description: input.description } : {}),
    completed: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  store.set(todo.id, todo);
  return copy(todo);
}

export function updateTodo(
  id: string,
  patch: UpdateTodoInput,
): Todo | undefined {
  const store = getStore();
  const current = store.get(id);
  if (!current) return undefined;

  const next: Todo = {
    ...current,
    ...(patch.title !== undefined ? { title: patch.title } : {}),
    ...(patch.completed !== undefined ? { completed: patch.completed } : {}),
    updatedAt: nowIso(),
  };
  if (patch.description !== undefined) {
    if (patch.description) next.description = patch.description;
    else delete next.description;
  }

  store.set(id, next);
  return copy(next);
}

export function deleteTodo(id: string): boolean {
  return getStore().delete(id);
}

export function clearCompleted(): number {
  const store = getStore();
  let deleted = 0;
  for (const [id, todo] of store) {
    if (todo.completed) {
      store.delete(id);
      deleted++;
    }
  }
  return deleted;
}
