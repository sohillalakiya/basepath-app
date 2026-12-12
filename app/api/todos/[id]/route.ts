import { connection } from "next/server";
import { notFound, parseBody } from "@/lib/http";
import { updateTodoSchema } from "@/lib/todos/schema";
import { deleteTodo, getTodo, updateTodo } from "@/lib/todos/service";

type Context = RouteContext<"/api/todos/[id]">;

// GET /api/todos/:id
export async function GET(_request: Request, ctx: Context) {
  await connection();
  const { id } = await ctx.params;
  const todo = getTodo(id);
  return todo ? Response.json(todo) : notFound();
}

// PATCH /api/todos/:id  { title?, description?, completed? }
export async function PATCH(request: Request, ctx: Context) {
  const { id } = await ctx.params;
  const body = await parseBody(request, updateTodoSchema);
  if (!body.ok) return body.response;

  const todo = updateTodo(id, body.data);
  return todo ? Response.json(todo) : notFound();
}

// DELETE /api/todos/:id
export async function DELETE(_request: Request, ctx: Context) {
  const { id } = await ctx.params;
  return deleteTodo(id) ? new Response(null, { status: 204 }) : notFound();
}
