import type { z } from "zod";

/** Largest JSON body the API accepts, in characters. */
export const MAX_BODY_CHARS = 16_384;

export type ApiErrorCode =
  | "invalid_json"
  | "payload_too_large"
  | "validation_error"
  | "not_found"
  | "limit_reached";

export type ApiErrorBody = {
  error: { code: ApiErrorCode; message: string; details?: unknown };
};

export function errorResponse(
  status: number,
  code: ApiErrorCode,
  message: string,
  details?: unknown,
): Response {
  const body: ApiErrorBody = {
    error: { code, message, ...(details === undefined ? {} : { details }) },
  };
  return Response.json(body, { status });
}

export function validationError(error: z.ZodError): Response {
  const details = error.issues.map((issue) => ({
    path: issue.path.map(String).join("."),
    message: issue.message,
  }));
  return errorResponse(400, "validation_error", "Invalid request", details);
}

export function notFound(what = "Todo"): Response {
  return errorResponse(404, "not_found", `${what} not found`);
}

type ParsedBody = { ok: true; data: unknown } | { ok: false; response: Response };

/** Reads and parses a JSON body, returning a ready error response on failure. */
export async function readJson(request: Request): Promise<ParsedBody> {
  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) {
    return {
      ok: false,
      response: errorResponse(
        413,
        "payload_too_large",
        `Body must be at most ${MAX_BODY_CHARS} characters`,
      ),
    };
  }
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return {
      ok: false,
      response: errorResponse(400, "invalid_json", "Body must be valid JSON"),
    };
  }
}

/** Parses a body against a schema: the validated data, or an error response. */
export async function parseBody<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<{ ok: true; data: z.infer<T> } | { ok: false; response: Response }> {
  const body = await readJson(request);
  if (!body.ok) return body;
  const result = schema.safeParse(body.data);
  if (!result.success) {
    return { ok: false, response: validationError(result.error) };
  }
  return { ok: true, data: result.data };
}
