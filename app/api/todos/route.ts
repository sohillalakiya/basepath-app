import { connection } from "next/server";
import { withBasePath } from "@/lib/base-path";
import { errorResponse, parseBody, validationError } from "@/lib/http";
import { createTodoSchema, listQuerySchema } from "@/lib/todos/schema";
import {
  clearCompleted,
  counts,
  createTodo,
  listTodos,
  TodoLimitError,
} from "@/lib/todos/service";

// GET /api/todos?status=&q=&sort=&order=
export async function GET(request: Request) {
  // The store is in memory: wait for a real request so the list is not
  // prerendered at build time.
  await connection();

  const params = Object.fromEntries(new URL(request.url).searchParams);
  const query = listQuerySchema.safeParse(params);
  if (!query.success) return validationError(query.error);

  return Response.json({ data: listTodos(query.data), meta: counts() });
}

// POST /api/todos  { title, description? }
export async function POST(request: Request) {
  const body = await parseBody(request, createTodoSchema);
  if (!body.ok) return body.response;

  try {
    const todo = createTodo(body.data);
    return Response.json(todo, {
      status: 201,
      headers: { Location: withBasePath(`/api/todos/${todo.id}`) },
    });
  } catch (error) {
    if (error instanceof TodoLimitError) {
      return errorResponse(409, "limit_reached", error.message);
    }
    throw error;
  }
}

// DELETE /api/todos?status=completed  (clear completed)
export async function DELETE(request: Request) {
  const status = new URL(request.url).searchParams.get("status");
  if (status !== "completed") {
    return errorResponse(
      400,
      "validation_error",
      "Bulk delete requires ?status=completed",
    );
  }
  return Response.json({ deleted: clearCompleted() });
}
