import { z } from "zod";
import {
  createTodoSchema,
  listQuerySchema,
  updateTodoSchema,
} from "@/lib/todos/schema";
import { withBasePath } from "@/lib/base-path";

// Request schemas come from the same zod schemas the handlers validate with,
// so the published spec cannot drift from the real validation rules.
const toSchema = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { io: "input", target: "openapi-3.0" });

const EXAMPLE_ID = "7a3b787e-3660-4457-8090-b592fa3c5893";

const todo = {
  type: "object",
  required: ["id", "title", "completed", "createdAt", "updatedAt"],
  properties: {
    id: { type: "string", format: "uuid", example: EXAMPLE_ID },
    title: { type: "string", example: "Buy milk" },
    description: { type: "string", example: "2 litres" },
    completed: { type: "boolean", example: false },
    createdAt: { type: "string", format: "date-time" },
    updatedAt: { type: "string", format: "date-time" },
  },
};

const error = {
  type: "object",
  required: ["error"],
  properties: {
    error: {
      type: "object",
      required: ["code", "message"],
      properties: {
        code: {
          type: "string",
          enum: [
            "invalid_json",
            "payload_too_large",
            "validation_error",
            "not_found",
            "limit_reached",
          ],
        },
        message: { type: "string" },
        details: {},
      },
    },
  },
};

const json = (schema: object) => ({ "application/json": { schema } });
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const errorResponse = (description: string) => ({
  description,
  content: json(ref("Error")),
});

const idParam = {
  name: "id",
  in: "path",
  required: true,
  schema: { type: "string" },
  example: EXAMPLE_ID,
};

const queryParam = (name: keyof typeof listQuerySchema.shape) => ({
  name,
  in: "query",
  required: false,
  schema: toSchema(listQuerySchema.shape[name]),
});

export const openApiDocument = {
  openapi: "3.0.3",
  info: {
    title: "Todos API",
    version: "1.0.0",
    description:
      "REST API for a single shared to-do list. Data is kept in memory.",
  },
  // Paths below are relative to this URL. Concatenation only: see
  // lib/base-path.ts for why the base path must not be branched on.
  servers: [{ url: withBasePath("/api") }],
  paths: {
    "/todos": {
      get: {
        operationId: "listTodos",
        summary: "List todos",
        parameters: [
          queryParam("status"),
          queryParam("q"),
          queryParam("sort"),
          queryParam("order"),
        ],
        responses: {
          "200": {
            description: "Matching todos and list-wide counts",
            content: json({
              type: "object",
              required: ["data", "meta"],
              properties: {
                data: { type: "array", items: ref("Todo") },
                meta: ref("TodoCounts"),
              },
            }),
          },
          "400": errorResponse("Invalid query"),
        },
      },
      post: {
        operationId: "createTodo",
        summary: "Create a todo",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: toSchema(createTodoSchema),
              example: { title: "Buy milk", description: "2 litres" },
            },
          },
        },
        responses: {
          "201": { description: "Created", content: json(ref("Todo")) },
          "400": errorResponse("Invalid JSON or body"),
          "409": errorResponse("The list is full"),
          "413": errorResponse("Body too large"),
        },
      },
      delete: {
        operationId: "clearCompletedTodos",
        summary: "Delete all completed todos",
        parameters: [
          {
            name: "status",
            in: "query",
            required: true,
            schema: { type: "string", enum: ["completed"] },
          },
        ],
        responses: {
          "200": {
            description: "Number of deleted todos",
            content: json({
              type: "object",
              required: ["deleted"],
              properties: { deleted: { type: "integer", minimum: 0 } },
            }),
          },
          "400": errorResponse("Missing ?status=completed"),
        },
      },
    },
    "/todos/{id}": {
      parameters: [idParam],
      get: {
        operationId: "getTodo",
        summary: "Get one todo",
        responses: {
          "200": { description: "The todo", content: json(ref("Todo")) },
          "404": errorResponse("No todo with that id"),
        },
      },
      patch: {
        operationId: "updateTodo",
        summary: "Update a todo",
        description:
          "Send at least one field. An empty description clears it.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: toSchema(updateTodoSchema),
              example: { completed: true },
            },
          },
        },
        responses: {
          "200": { description: "The updated todo", content: json(ref("Todo")) },
          "400": errorResponse("Invalid JSON or body"),
          "404": errorResponse("No todo with that id"),
          "413": errorResponse("Body too large"),
        },
      },
      delete: {
        operationId: "deleteTodo",
        summary: "Delete a todo",
        responses: {
          "204": { description: "Deleted" },
          "404": errorResponse("No todo with that id"),
        },
      },
    },
    "/health": {
      get: {
        operationId: "health",
        summary: "Liveness check",
        responses: {
          "200": {
            description: "The server is up",
            content: json({
              type: "object",
              properties: { status: { type: "string", enum: ["ok"] } },
            }),
          },
        },
      },
    },
  },
  components: {
    schemas: {
      Todo: todo,
      TodoCounts: {
        type: "object",
        required: ["total", "active", "completed"],
        properties: {
          total: { type: "integer" },
          active: { type: "integer" },
          completed: { type: "integer" },
        },
      },
      Error: error,
    },
  },
};

