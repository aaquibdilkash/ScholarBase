"use client";

import { SlidersHorizontal } from "lucide-react";

import { Select } from "@/components/ui/Select";
import type { FilterSpec, FilterValues } from "@/lib/list-filters/types";

import { FilterMenu } from "./FilterMenu";

/**
 * The filter row shared by every list page: one chip per declared filter, a
 * clear-all once anything is selected. Search stays separate (see
 * `SearchInput`), so a list can opt into filters without changing its search.
 */
export function ListFilterBar({
  spec,
  values,
  onToggle,
  onClearAll,
  sort,
  className = "",
}: {
  spec: FilterSpec;
  values: FilterValues;
  onToggle: (key: string, value: string) => void;
  onClearAll: () => void;
  /** Optional ordering control rendered at the end of the row. */
  sort?: {
    options: readonly { value: string; label: string }[];
    value: string;
    onChange: (value: string) => void;
  };
  className?: string;
}) {
  if (spec.length === 0 && !sort) return null;

  const activeCount = spec.reduce(
    (total, field) => total + (values[field.key]?.length ?? 0),
    0,
  );

  return (
    <div
      role="group"
      aria-label="Filters"
      className={`flex flex-wrap items-center gap-2 ${className}`.trim()}
    >
      {spec.length > 0 && (
        <>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            Filter
          </span>
          {spec.map((field) => (
            <FilterMenu
              key={field.key}
              field={field}
              selected={values[field.key] ?? []}
              onToggle={(value) => onToggle(field.key, value)}
            />
          ))}
        </>
      )}
      {activeCount > 0 && (
        <button
          type="button"
          onClick={onClearAll}
          className="rounded-full px-2 py-1 text-xs font-medium text-slate-600 underline-offset-2 transition hover:text-slate-900 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 dark:text-slate-400 dark:hover:text-slate-100"
        >
          Clear all
        </button>
      )}
      {sort && sort.options.length > 0 && (
        <div className="ml-auto flex items-center gap-1.5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Sort
          </span>
          <Select
            aria-label="Sort order"
            value={sort.value}
            onChange={(event) => sort.onChange(event.target.value)}
            className="min-h-0 py-1.5 text-xs"
            containerClassName="min-w-36"
          >
            {sort.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
      )}
    </div>
  );
}
