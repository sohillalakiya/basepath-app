"use client";

import { Plus } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { NewTodo } from "@/lib/todos/api-client";
import { DESCRIPTION_MAX, TITLE_MAX } from "@/lib/todos/limits";

export function TodoForm({
  onCreate,
}: {
  onCreate: (input: NewTodo) => Promise<boolean>;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [showDetails, setShowDetails] = useState(false);
  const [pending, setPending] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  const canSubmit = title.trim().length > 0 && !pending;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    setPending(true);
    const ok = await onCreate({
      title: title.trim(),
      ...(description.trim() ? { description: description.trim() } : {}),
    });
    setPending(false);
    if (ok) {
      setTitle("");
      setDescription("");
      setShowDetails(false);
    }
    titleRef.current?.focus();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Input
          ref={titleRef}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What needs to be done?"
          aria-label="New todo title"
          maxLength={TITLE_MAX}
          autoComplete="off"
          className="h-9"
        />
        <Button type="submit" size="lg" disabled={!canSubmit}>
          <Plus aria-hidden="true" />
          {pending ? "Adding…" : "Add"}
        </Button>
      </div>
      {showDetails ? (
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder="Add details (optional)"
          aria-label="New todo details"
          maxLength={DESCRIPTION_MAX}
          rows={2}
          autoFocus
        />
      ) : (
        <button
          type="button"
          onClick={() => setShowDetails(true)}
          className="w-fit rounded-sm text-xs text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          + Add details
        </button>
      )}
    </form>
  );
}
