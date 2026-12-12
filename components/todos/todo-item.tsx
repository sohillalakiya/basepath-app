"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { TodoPatch } from "@/lib/todos/api-client";
import { DESCRIPTION_MAX, TITLE_MAX } from "@/lib/todos/limits";
import type { Todo } from "@/lib/todos/types";
import { cn } from "@/lib/utils";
import { formatRelative, useNow } from "./use-now";

type Props = {
  todo: Todo;
  onUpdate: (todo: Todo, patch: TodoPatch) => Promise<boolean>;
  onDelete: (todo: Todo) => void;
};

export function TodoItem({ todo, onUpdate, onDelete }: Props) {
  const [editing, setEditing] = useState(false);

  return (
    <li className="group flex items-start gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-muted/50 has-focus-visible:bg-muted/50">
      <Checkbox
        checked={todo.completed}
        onCheckedChange={(checked) =>
          void onUpdate(todo, { completed: checked === true })
        }
        disabled={editing}
        className="mt-0.5"
        aria-label={`Mark "${todo.title}" as ${todo.completed ? "not done" : "done"}`}
      />

      {editing ? (
        <EditForm
          todo={todo}
          onCancel={() => setEditing(false)}
          onSave={async (patch) => {
            if (await onUpdate(todo, patch)) setEditing(false);
          }}
        />
      ) : (
        <>
          <div
            className="min-w-0 flex-1"
            onDoubleClick={() => setEditing(true)}
          >
            <p
              className={cn(
                "text-sm leading-5 font-medium break-words transition-colors",
                todo.completed && "text-muted-foreground line-through",
              )}
            >
              {todo.title}
            </p>
            {todo.description && (
              <p
                className={cn(
                  "mt-0.5 text-sm break-words whitespace-pre-line text-muted-foreground",
                  todo.completed && "opacity-70",
                )}
              >
                {todo.description}
              </p>
            )}
            <CreatedAt iso={todo.createdAt} />
          </div>

          <div className="flex shrink-0 gap-0.5 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-has-focus-visible:opacity-100">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setEditing(true)}
                  aria-label={`Edit "${todo.title}"`}
                >
                  <Pencil />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Edit</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onDelete(todo)}
                  aria-label={`Delete "${todo.title}"`}
                  className="hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Delete</TooltipContent>
            </Tooltip>
          </div>
        </>
      )}
    </li>
  );
}

function CreatedAt({ iso }: { iso: string }) {
  const now = useNow();
  return (
    <time
      dateTime={iso}
      title={now === null ? undefined : new Date(iso).toLocaleString()}
      className="mt-1 block min-h-4 text-xs text-muted-foreground/80"
    >
      {now === null ? null : `Added ${formatRelative(iso, now)}`}
    </time>
  );
}

function EditForm({
  todo,
  onSave,
  onCancel,
}: {
  todo: Todo;
  onSave: (patch: TodoPatch) => Promise<void>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(todo.title);
  const [description, setDescription] = useState(todo.description ?? "");
  const [saving, setSaving] = useState(false);

  const trimmedTitle = title.trim();
  const trimmedDescription = description.trim();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!trimmedTitle || saving) return;

    const patch: TodoPatch = {};
    if (trimmedTitle !== todo.title) patch.title = trimmedTitle;
    if (trimmedDescription !== (todo.description ?? "")) {
      patch.description = trimmedDescription;
    }
    if (Object.keys(patch).length === 0) return onCancel();

    setSaving(true);
    await onSave(patch);
    setSaving(false);
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
      className="flex min-w-0 flex-1 flex-col gap-2"
    >
      <Input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        aria-label="Todo title"
        aria-invalid={!trimmedTitle}
        maxLength={TITLE_MAX}
        autoFocus
        onFocus={(e) => e.currentTarget.select()}
      />
      <Textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}
        placeholder="Details (optional)"
        aria-label="Todo details"
        maxLength={DESCRIPTION_MAX}
        rows={2}
      />
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Enter to save · Esc to cancel
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={!trimmedTitle || saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
    </form>
  );
}
