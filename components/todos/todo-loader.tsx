import { connection } from "next/server";
import { DEFAULT_QUERY } from "@/lib/todos/query";
import { listTodos } from "@/lib/todos/service";
import { TodoBoard } from "./todo-board";

/** Reads the current list at request time and hands it to the client board. */
export async function TodoLoader() {
  // The store is in memory: never prerender its contents at build time.
  await connection();
  return <TodoBoard initialTodos={listTodos(DEFAULT_QUERY)} />;
}
