import { ListTodo } from "lucide-react";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { TodoLoader } from "@/components/todos/todo-loader";
import { TodoSkeleton } from "@/components/todos/todo-skeleton";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-10 sm:py-16">
      <header className="flex items-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
          <ListTodo className="size-5" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Todos</h1>
          <p className="text-sm text-muted-foreground">
            Plan your day, one task at a time.
          </p>
        </div>
        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </header>

      <Suspense fallback={<TodoSkeleton />}>
        <TodoLoader />
      </Suspense>

      <footer className="text-center text-xs text-muted-foreground">
        Double-click a todo to edit · Press{" "}
        <kbd className="rounded border bg-muted px-1 font-mono">/</kbd> to
        search
      </footer>
    </main>
  );
}
