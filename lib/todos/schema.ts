import { z } from "zod";
import { DESCRIPTION_MAX, QUERY_MAX, TITLE_MAX } from "./limits";

const title = z
  .string()
  .trim()
  .min(1, { error: "Title is required" })
  .max(TITLE_MAX, { error: `Title must be at most ${TITLE_MAX} characters` });

const description = z
  .string()
  .trim()
  .max(DESCRIPTION_MAX, {
    error: `Description must be at most ${DESCRIPTION_MAX} characters`,
  });

export const createTodoSchema = z.strictObject({
  title,
  // An empty description on create means "no description".
  description: description
    .optional()
    .transform((value) => (value ? value : undefined)),
});

export const updateTodoSchema = z
  .strictObject({
    title: title.optional(),
    // An empty string clears the description.
    description: description.optional(),
    completed: z.boolean().optional(),
  })
  .refine((patch) => Object.keys(patch).length > 0, {
    error: "Provide at least one field to update",
  });

export const listQuerySchema = z.object({
  status: z.enum(["all", "active", "completed"]).default("all"),
  q: z.string().trim().max(QUERY_MAX).default(""),
  sort: z.enum(["createdAt", "title", "status"]).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

// Written out so callers may omit description; the schema output fits it.
export type CreateTodoInput = { title: string; description?: string };
export type UpdateTodoInput = z.infer<typeof updateTodoSchema>;
export type ListQuery = z.infer<typeof listQuerySchema>;
