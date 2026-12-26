"use client";

import { useMemo } from "react";
import { useIsFetching } from "@tanstack/react-query";

import { getWatchlistJournals } from "@/app/actions/journals";
import { JournalCard } from "@/components/journals/JournalCard";
import { ListSkeleton } from "@/components/cards/ListSkeleton";
import { CacheBackedList } from "@/components/layout/CacheBackedList";
import { SearchInput } from "@/components/ui/SearchInput";
import { ListFilterBar } from "@/components/ui/filters/ListFilterBar";
import { useListFilters } from "@/hooks/useListFilters";
import { useListSearch } from "@/hooks/useListSearch";
import {
  JOURNAL_SORTS,
  JOURNAL_WATCHLIST_FILTER_SPEC,
} from "@/lib/list-filters/journal";
import { serializeFilterValues } from "@/lib/list-filters/parse";
import { DEFAULT_SORT, type FilterValues } from "@/lib/list-filters/types";
import type { JournalWithAuthor } from "@/types/cards";

const PAGE_SIZE = 10;

export function WatchlistList({
  initialItems,
  totalCount,
  currentUserId,
  initialQuery,
  initialFilters = {},
  initialSort,
}: {
  initialItems: JournalWithAuthor[];
  totalCount: number;
  currentUserId?: string;
  initialQuery?: string;
  initialFilters?: FilterValues;
  initialSort?: string;
}) {
  const { query, setQuery, appliedQuery, isDebouncing, handleSearch, handleClear } =
    useListSearch("/journal-finder/watchlist", initialQuery);
  const {
    values,
    appliedValues,
    appliedCount,
    toggle,
    clearAll,
    sort,
    setSort,
  } = useListFilters(
    JOURNAL_WATCHLIST_FILTER_SPEC,
    "/journal-finder/watchlist",
    initialFilters,
    {
      sorts: JOURNAL_SORTS,
      initialSort,
    },
  );

  const filterKey = serializeFilterValues(appliedValues);
  const queryKey = useMemo(
    () => ["journal-watchlist", appliedQuery, filterKey, sort] as const,
    [appliedQuery, filterKey, sort],
  );
  const isFetching = useIsFetching({ queryKey, exact: true }) > 0;
  const isSearching = isDebouncing || isFetching;
  const initialSortKey = initialSort || DEFAULT_SORT;
  const isServerQuery =
    appliedQuery === (initialQuery ?? "") &&
    filterKey === serializeFilterValues(initialFilters) &&
    sort === initialSortKey;

  return (
    <div className="space-y-4">
      <form onSubmit={handleSearch}>
        <SearchInput
          value={query}
          activeQuery={appliedQuery}
          onChange={(e) => setQuery(e.target.value)}
          onClear={handleClear}
          loading={isSearching}
          placeholder="Filter by title or ISSN..."
        />
      </form>

      <ListFilterBar
        spec={JOURNAL_WATCHLIST_FILTER_SPEC}
        values={values}
        onToggle={toggle}
        onClearAll={clearAll}
        sort={{
          options: JOURNAL_SORTS,
          value: sort,
          onChange: setSort,
        }}
      />

      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
        {totalCount.toLocaleString("en-US")} discontinued / formerly indexed
        journal{totalCount === 1 ? "" : "s"}.
      </p>

      {isDebouncing ? (
        <ListSkeleton count={3} />
      ) : (
        <CacheBackedList<JournalWithAuthor>
          queryKey={queryKey}
          initialItems={isServerQuery ? initialItems : undefined}
          chunkSize={PAGE_SIZE}
          showLoadMoreButton
          loadingSkeleton={<ListSkeleton count={3} />}
          fetchPage={(cursor) =>
            getWatchlistJournals(
              appliedQuery,
              PAGE_SIZE,
              cursor,
              appliedValues,
              sort,
            )
          }
          className="grid gap-6"
          emptyMessage="No discontinued Scopus titles match this filter."
          emptyState={
            appliedCount > 0 ? (
              <div className="rounded-[24px] border border-dashed border-slate-200 bg-white/80 px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900/60">
                <p className="font-medium text-slate-500 dark:text-slate-400">
                  No discontinued Scopus titles match your search and filters.
                </p>
                <button
                  type="button"
                  onClick={clearAll}
                  className="mt-3 rounded-full border border-slate-300 px-4 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Clear filters
                </button>
              </div>
            ) : undefined
          }
          renderItem={(journal) => (
            <JournalCard
              key={journal.id}
              journal={journal}
              currentUserId={currentUserId}
            />
          )}
        />
      )}
    </div>
  );
}
