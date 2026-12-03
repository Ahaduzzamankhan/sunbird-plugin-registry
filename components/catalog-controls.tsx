"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search } from "lucide-react";
import { SORT_OPTIONS, type SortOption } from "@/lib/constants";
import { Input, Select } from "./ui/field";

export function CatalogControls({
  initialQuery,
  initialSort,
  total,
}: {
  initialQuery: string;
  initialSort: SortOption;
  total: number;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [sort, setSort] = useState<SortOption>(initialSort);
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  function navigate(nextQuery: string, nextSort: string) {
    const params = new URLSearchParams();
    const trimmed = nextQuery.trim();
    if (trimmed) params.set("q", trimmed);
    if (nextSort !== "trending") params.set("sort", nextSort);
    const queryString = params.toString();
    startTransition(() => {
      router.replace(queryString ? `/plugins?${queryString}` : "/plugins", { scroll: false });
    });
  }

  function handleQueryChange(value: string) {
    setQuery(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => navigate(value, sort), 350);
  }

  function handleSortChange(value: string) {
    setSort(value as SortOption);
    if (timer.current) clearTimeout(timer.current);
    navigate(query, value);
  }

  return (
    <form
      method="get"
      action="/plugins"
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        if (timer.current) clearTimeout(timer.current);
        navigate(query, sort);
      }}
      className="flex flex-col gap-3 sm:flex-row sm:items-center"
    >
      <div className="relative flex-1">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-on-surface-variant"
        />
        <Input
          name="q"
          type="search"
          value={query}
          onChange={(event) => handleQueryChange(event.target.value)}
          placeholder="Search plugins"
          aria-label="Search plugins"
          autoComplete="off"
          className="pl-9"
        />
      </div>

      <div className="flex items-center gap-2">
        <label htmlFor="sort" className="sr-only">
          Sort plugins
        </label>
        <Select
          id="sort"
          name="sort"
          value={sort}
          onChange={(event) => handleSortChange(event.target.value)}
          className="w-44"
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>

        <span className="text-xs whitespace-nowrap text-on-surface-variant" aria-live="polite">
          {pending ? (
            <Loader2 aria-label="Updating results" className="size-4 animate-spin" />
          ) : (
            `${total} ${total === 1 ? "plugin" : "plugins"}`
          )}
        </span>
      </div>
    </form>
  );
}
