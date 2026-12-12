import type { Todo } from "./types";

// The store lives on globalThis so that every route bundle in the server
// process, and every hot reload in development, shares one instance.
const STORE_KEY = Symbol.for("todo-app.store");

type GlobalWithStore = typeof globalThis & {
  [STORE_KEY]?: Map<string, Todo>;
};

export function getStore(): Map<string, Todo> {
  const g = globalThis as GlobalWithStore;
  g[STORE_KEY] ??= new Map<string, Todo>();
  return g[STORE_KEY];
}

/** Test helper: empties the store. */
export function resetStore(): void {
  getStore().clear();
}
