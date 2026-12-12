import { connection } from "next/server";

// GET /api/health: liveness probe for Docker and load balancers.
export async function GET() {
  await connection();
  return Response.json(
    { status: "ok" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
