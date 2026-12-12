# REST API reference

All paths below sit under the app's base path (`BASE_PATH` in `.env`). With `BASE_PATH=/todo`, `/api/todos` means `http://localhost:5656/todo/api/todos`. At the root (empty `BASE_PATH`) it is `http://localhost:5656/api/todos`.

Request and response bodies are JSON.

## OpenAPI

The machine-readable spec is served at `<BASE_PATH>/api/openapi.json`, for example `http://localhost:5656/todo/api/openapi.json` (OpenAPI 3.0.3).

- Its server URL is `<BASE_PATH>/api`, and its paths are relative to that: `/todos`, `/todos/{id}`, `/health`.
- Request schemas are generated from the same zod schemas the API validates with (`lib/todos/schema.ts`), so the spec and the validation cannot disagree.
- You can import it into Postman, Insomnia or Swagger UI.

## Todo object

```json
{
  "id": "7a3b787e-3660-4457-8090-b592fa3c5893",
  "title": "Buy milk",
  "description": "2 litres",
  "completed": false,
  "createdAt": "2026-12-12T04:59:59.817Z",
  "updatedAt": "2026-12-12T04:59:59.817Z"
}
```

| Field | Type | Notes |
|---|---|---|
| `id` | string (UUID) | Set by the server |
| `title` | string | 1–200 characters after trimming |
| `description` | string, optional | At most 1000 characters. Left out when empty |
| `completed` | boolean | `false` for new todos |
| `createdAt`, `updatedAt` | string | ISO 8601 timestamps in UTC |

## Endpoints

| Method | Path | Body / query | Success |
|---|---|---|---|
| GET | `/api/todos` | `?status=all\|active\|completed&q=<text>&sort=createdAt\|title\|status&order=asc\|desc` | `200 { data: Todo[], meta: { total, active, completed } }` |
| POST | `/api/todos` | `{ "title": string, "description"?: string }` | `201 Todo`, with a `Location` header that includes the base path |
| DELETE | `/api/todos?status=completed` | — | `200 { deleted: number }` |
| GET | `/api/todos/:id` | — | `200 Todo` |
| PATCH | `/api/todos/:id` | any of `{ "title", "description", "completed" }` | `200 Todo` |
| DELETE | `/api/todos/:id` | — | `204`, no body |
| GET | `/api/health` | — | `200 { status: "ok" }` |
| GET | `/api/openapi.json` | — | `200` OpenAPI 3.0 document |

### Notes

- List defaults: `status=all`, `q` empty, `sort=createdAt`, `order=desc`.
- `q` matches the title or description, ignoring case.
- `meta` always counts the whole list, not just the filtered result.
- `sort=status` puts active todos before completed ones (with `order=asc`), newest first within each group.
- PATCH needs at least one field. `"description": ""` removes the description.
- Bodies with fields the API does not know are rejected.
- `DELETE /api/todos` without `?status=completed` is rejected, so a bare call cannot wipe the list.
- The list holds at most 500 todos, and request bodies may be at most 16 KB.

## Errors

Every error has the same shape:

```json
{
  "error": {
    "code": "validation_error",
    "message": "Invalid request",
    "details": [{ "path": "title", "message": "Title is required" }]
  }
}
```

`details` is present only for validation errors.

| Status | `code` | When |
|---|---|---|
| 400 | `invalid_json` | The body is not valid JSON |
| 400 | `validation_error` | The body or query fails validation, or has unknown fields |
| 404 | `not_found` | No todo with that id |
| 409 | `limit_reached` | The list already holds 500 todos |
| 413 | `payload_too_large` | The body is over 16 KB |

## Examples

```bash
API=localhost:5656/todo/api    # use your BASE_PATH; localhost:5656/api at the root

# Create
curl -X POST $API/todos \
  -H 'content-type: application/json' \
  -d '{"title":"Buy milk","description":"2 litres"}'

# List active todos that match "milk"
curl "$API/todos?status=active&q=milk"

# Mark done
curl -X PATCH $API/todos/<id> \
  -H 'content-type: application/json' \
  -d '{"completed":true}'

# Delete one
curl -X DELETE $API/todos/<id>

# Clear all completed
curl -X DELETE "$API/todos?status=completed"

# Health check
curl $API/health
```
