"use client";

import {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from "react";

import { ListFilterBar } from "@/components/ui/filters/ListFilterBar";
import { useListFilters } from "@/hooks/useListFilters";
import { JOURNAL_FILTER_SPEC } from "@/lib/list-filters/journal";
import type { FilterValues } from "@/lib/list-filters/types";

type JournalFilterContextValue = {
  /** Immediate chip state. */
  values: FilterValues;
  /** Debounced state the catalogue query and matcher submit read. */
  appliedValues: FilterValues;
  toggle: (key: string, value: string) => void;
  clearAll: () => void;
  activeCount: number;
  /** Selected options in the debounced set the catalogue is showing. */
  appliedCount: number;
};

const JournalFilterContext =
  createContext<JournalFilterContextValue | null>(null);

/**
 * One filter state for the whole Journal Finder page.
 *
 * The catalogue list and the abstract matcher are siblings, so they must share
 * a single URL-backed state; two independent `useListFilters` instances would
 * each write the URL and never re-render the other.
 */
export function JournalFilterProvider({
  initialValues,
  children,
}: {
  initialValues: FilterValues;
  children: ReactNode;
}) {
  const { values, appliedValues, toggle, clearAll, activeCount, appliedCount } =
    useListFilters(JOURNAL_FILTER_SPEC, "/journal-finder", initialValues);

  const contextValue = useMemo(
    () => ({ values, appliedValues, toggle, clearAll, activeCount, appliedCount }),
    [values, appliedValues, toggle, clearAll, activeCount, appliedCount],
  );

  return (
    <JournalFilterContext.Provider value={contextValue}>
      {children}
    </JournalFilterContext.Provider>
  );
}

export function useJournalFilters() {
  const context = useContext(JournalFilterContext);
  if (!context) {
    throw new Error(
      "useJournalFilters must be used within JournalFilterProvider",
    );
  }
  return context;
}

/** The shared filter row, wired to the Journal Finder spec. */
export function JournalFilterBar({ className }: { className?: string }) {
  const { values, toggle, clearAll } = useJournalFilters();
  return (
    <ListFilterBar
      spec={JOURNAL_FILTER_SPEC}
      values={values}
      onToggle={toggle}
      onClearAll={clearAll}
      className={className}
    />
  );
}
