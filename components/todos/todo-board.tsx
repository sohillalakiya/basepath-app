"use client";

import {
  CircleCheckBig,
  ClipboardList,
  ListChecks,
  SearchX,
} from "lucide-react";
import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import {
  ApiError,
  todoApi,
  type NewTodo,
  type TodoPatch,
} from "@/lib/todos/api-client";
import { applyQuery, countTodos } from "@/lib/todos/query";
import type { SortOrder, Todo, TodoSort, TodoStatus } from "@/lib/todos/types";
import { TodoEmpty } from "./todo-empty";
import { TodoForm } from "./todo-form";
import { TodoItem } from "./todo-item";
import { TodoToolbar, type SortKey } from "./todo-toolbar";

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Could not reach the server. Check your connection and try again.";
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function TodoBoard({ initialTodos }: { initialTodos: Todo[] }) {
  const [todos, setTodos] = useState(initialTodos);
  const [status, setStatus] = useState<TodoStatus>("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("createdAt:desc");
  const deferredSearch = useDeferredValue(search);

  // Count of in-flight writes; a background refresh must not overwrite
  // optimistic state while one is pending.
  const inFlight = useRef(0);

  const counts = useMemo(() => countTodos(todos), [todos]);
  const visible = useMemo(() => {
    const [sortField, order] = sort.split(":") as [TodoSort, SortOrder];
    return applyQuery(todos, {
      status,
      q: deferredSearch,
      sort: sortField,
      order,
    });
  }, [todos, status, deferredSearch, sort]);

  // The list is shared by everyone using the app: refresh it when the tab
  // becomes visible again so changes made elsewhere show up.
  useEffect(() => {
    async function refresh() {
      if (document.visibilityState !== "visible" || inFlight.current > 0) {
        return;
      }
      try {
        const { data } = await todoApi.list();
        if (inFlight.current === 0) setTodos(data);
      } catch {
        // Keep the current list; the next action will surface any error.
      }
    }
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);

  async function track<T>(work: () => Promise<T>): Promise<T> {
    inFlight.current++;
    try {
      return await work();
    } finally {
      inFlight.current--;
    }
  }

  const replace = (todo: Todo) =>
    setTodos((prev) => prev.map((t) => (t.id === todo.id ? todo : t)));
  const drop = (id: string) =>
    setTodos((prev) => prev.filter((t) => t.id !== id));

  async function handleCreate(input: NewTodo): Promise<boolean> {
    return track(async () => {
      try {
        const todo = await todoApi.create(input);
        setTodos((prev) => [todo, ...prev]);
        return true;
      } catch (error) {
        toast.error("Could not add the todo", {
          description: errorMessage(error),
        });
        return false;
      }
    });
  }

  async function handleUpdate(todo: Todo, patch: TodoPatch): Promise<boolean> {
    const optimistic: Todo = { ...todo, ...patch };
    if (patch.description === "") delete optimistic.description;
    replace(optimistic);

    return track(async () => {
      try {
        replace(await todoApi.update(todo.id, patch));
        return true;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          drop(todo.id);
          toast.error("That todo no longer exists", {
            description: "It was deleted elsewhere.",
          });
        } else {
          replace(todo);
          toast.error("Could not save the change", {
            description: errorMessage(error),
          });
        }
        return false;
      }
    });
  }

  async function restore(todo: Todo) {
    await track(async () => {
      try {
        let restored = await todoApi.create({
          title: todo.title,
          ...(todo.description ? { description: todo.description } : {}),
        });
        if (todo.completed) {
          restored = await todoApi.update(restored.id, { completed: true });
        }
        setTodos((prev) => [restored, ...prev]);
      } catch (error) {
        toast.error("Could not restore the todo", {
          description: errorMessage(error),
        });
      }
    });
  }

  async function handleDelete(todo: Todo) {
    drop(todo.id);
    await track(async () => {
      try {
        await todoApi.remove(todo.id);
      } catch (error) {
        // Already gone on the server is the outcome the user wanted.
        if (!(error instanceof ApiError && error.status === 404)) {
          setTodos((prev) => [todo, ...prev]);
          toast.error("Could not delete the todo", {
            description: errorMessage(error),
          });
          return;
        }
      }
      toast.success("Todo deleted", {
        description: todo.title,
        action: { label: "Undo", onClick: () => void restore(todo) },
      });
    });
  }

  async function handleClearCompleted() {
    const removed = todos.filter((t) => t.completed);
    setTodos((prev) => prev.filter((t) => !t.completed));
    await track(async () => {
      try {
        const { deleted } = await todoApi.clearCompleted();
        toast.success(`Cleared ${plural(deleted, "completed todo")}`);
      } catch (error) {
        setTodos((prev) => [...prev, ...removed]);
        toast.error("Could not clear completed todos", {
          description: errorMessage(error),
        });
      }
    });
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-5">
        <TodoForm onCreate={handleCreate} />

        <Tabs
          value={status}
          onValueChange={(value) => setStatus(value as TodoStatus)}
          className="gap-3"
        >
          <TodoToolbar
            counts={counts}
            search={search}
            onSearchChange={setSearch}
            sort={sort}
            onSortChange={setSort}
          />

          <TabsContent value={status} className="-mx-3">
            {visible.length > 0 ? (
              <ul className="flex flex-col" aria-label="Todos">
                {visible.map((todo) => (
                  <TodoItem
                    key={todo.id}
                    todo={todo}
                    onUpdate={handleUpdate}
                    onDelete={handleDelete}
                  />
                ))}
              </ul>
            ) : (
              <EmptyState
                total={counts.total}
                status={status}
                searching={deferredSearch.trim().length > 0}
                onClearSearch={() => setSearch("")}
              />
            )}
          </TabsContent>
        </Tabs>

        <div className="flex items-center justify-between border-t pt-4 text-sm text-muted-foreground">
          <p aria-live="polite">
            {counts.total === 0
              ? "Nothing to do yet"
              : `${plural(counts.active, "item")} left`}
          </p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                disabled={counts.completed === 0}
              >
                Clear completed
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Clear completed todos?</AlertDialogTitle>
                <AlertDialogDescription>
                  This permanently deletes{" "}
                  {plural(counts.completed, "completed todo")}. This cannot be
                  undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  onClick={() => void handleClearCompleted()}
                >
                  Clear completed
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardContent>
    </Card>
  );
}

function EmptyState({
  total,
  status,
  searching,
  onClearSearch,
}: {
  total: number;
  status: TodoStatus;
  searching: boolean;
  onClearSearch: () => void;
}) {
  if (total === 0) {
    return (
      <TodoEmpty
        icon={ClipboardList}
        title="No todos yet"
        description="Add your first task above to get started."
      />
    );
  }
  if (searching) {
    return (
      <TodoEmpty
        icon={SearchX}
        title="No matching todos"
        description="Try a different search term or filter."
        action={
          <Button variant="outline" size="sm" onClick={onClearSearch}>
            Clear search
          </Button>
        }
      />
    );
  }
  if (status === "active") {
    return (
      <TodoEmpty
        icon={CircleCheckBig}
        title="All done!"
        description="You have no active todos. Enjoy the free time."
      />
    );
  }
  return (
    <TodoEmpty
      icon={ListChecks}
      title="Nothing completed yet"
      description="Tick off a todo and it will show up here."
    />
  );
}
