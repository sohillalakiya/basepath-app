import { openApiDocument } from "@/lib/openapi";

// GET /api/openapi.json: OpenAPI 3.0 description of this API.
// Static content, so Next.js prerenders it at build time. Its server URL
// holds the base path marker, which the start script replaces.
export async function GET() {
  return Response.json(openApiDocument);
}
