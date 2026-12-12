"use client";

import { ArrowUpDown, Search } from "lucide-react";
import { useEffect, useRef } from "react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { QUERY_MAX } from "@/lib/todos/limits";
import type { SortOrder, TodoCounts, TodoSort } from "@/lib/todos/types";

export type SortKey = `${TodoSort}:${SortOrder}`;

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "createdAt:desc", label: "Newest first" },
  { value: "createdAt:asc", label: "Oldest first" },
  { value: "title:asc", label: "Title A–Z" },
  { value: "title:desc", label: "Title Z–A" },
  { value: "status:asc", label: "Active first" },
];

type Props = {
  counts: TodoCounts;
  search: string;
  onSearchChange: (value: string) => void;
  sort: SortKey;
  onSortChange: (value: SortKey) => void;
};

/** Status tabs, search and sort. Must render inside a <Tabs> root. */
export function TodoToolbar({
  counts,
  search,
  onSearchChange,
  sort,
  onSortChange,
}: Props) {
  const searchRef = useRef<HTMLInputElement>(null);

  // "/" focuses search unless the user is already typing somewhere.
  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target?.closest("input, textarea, select, [contenteditable='true']")
      ) {
        return;
      }
      event.preventDefault();
      searchRef.current?.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <TabsList aria-label="Filter todos by status" className="shrink-0">
        <StatusTab value="all" label="All" count={counts.total} />
        <StatusTab value="active" label="Active" count={counts.active} />
        <StatusTab
          value="completed"
          label="Completed"
          count={counts.completed}
        />
      </TabsList>

      <div className="flex min-w-0 flex-1 gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            ref={searchRef}
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onSearchChange("");
            }}
            placeholder="Search"
            aria-label="Search todos"
            aria-keyshortcuts="/"
            maxLength={QUERY_MAX}
            className="pr-8 pl-8"
          />
          {!search && (
            <kbd className="pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 rounded border bg-muted px-1.5 font-mono text-[10px] text-muted-foreground sm:block">
              /
            </kbd>
          )}
        </div>
        <Select
          value={sort}
          onValueChange={(value) => onSortChange(value as SortKey)}
        >
          <SelectTrigger aria-label="Sort todos" className="shrink-0">
            <ArrowUpDown className="text-muted-foreground" aria-hidden="true" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper" align="end">
            {SORT_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

function StatusTab({
  value,
  label,
  count,
}: {
  value: string;
  label: string;
  count: number;
}) {
  return (
    <TabsTrigger value={value} className="px-2.5">
      {label}
      <span className="rounded-full bg-muted-foreground/10 px-1.5 text-xs tabular-nums">
        {count}
      </span>
    </TabsTrigger>
  );
}
