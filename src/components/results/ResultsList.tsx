"use client";

import { useMemo } from "react";
import { useIsFetching } from "@tanstack/react-query";
import { useListSearch } from "@/hooks/useListSearch";
import { useListFilters } from "@/hooks/useListFilters";
import { listEmptyMessage } from "@/lib/list-search";
import { RESULT_FILTERS, RESULT_SORTS } from "@/lib/list-filters/modules";
import { serializeFilterValues } from "@/lib/list-filters/parse";
import { DEFAULT_SORT, type FilterValues } from "@/lib/list-filters/types";
import { SearchInput } from "@/components/ui/SearchInput";
import { ListFilterBar } from "@/components/ui/filters/ListFilterBar";
import { ResultCard } from "./ResultCard";
import type { ResultWithAuthor } from "@/types/cards";
import { CacheBackedList } from "@/components/layout/CacheBackedList";
import { getResults } from "@/app/actions/results";
import { RESULTS_BASE_PATH } from "@/lib/results/routes";

export function ResultsList({
  results,
  currentUserId,
  initialQuery,
  initialFilters,
  initialSort,
}: {
  results: ResultWithAuthor[];
  currentUserId?: string;
  initialQuery?: string;
  initialFilters: FilterValues;
  initialSort: string;
}) {
  const { query, setQuery, appliedQuery, isDebouncing, handleSearch, handleClear } = useListSearch(
    RESULTS_BASE_PATH,
    initialQuery,
  );
  const { values, appliedValues, appliedCount, sort, setSort, toggle, clearAll } =
    useListFilters(RESULT_FILTERS, RESULTS_BASE_PATH, initialFilters, {
      sorts: RESULT_SORTS,
      initialSort,
    });
  const filterKey = serializeFilterValues(appliedValues);
  // Client-side search: the key tracks the applied term, filters, and ordering,
  // so a change fetches its own first page instead of remounting the page.
  const queryKey = useMemo(
    () => ["results", appliedQuery, filterKey, sort] as const,
    [appliedQuery, filterKey, sort],
  );
  const isFetching = useIsFetching({ queryKey, exact: true }) > 0;
  const isSearching = isDebouncing || isFetching;
  // Only the server-rendered term, filter set, and ordering seed the cache.
  const isServerQuery =
    appliedQuery === (initialQuery ?? "") &&
    filterKey === serializeFilterValues(initialFilters) &&
    sort === initialSort;

  return (
    <div>
      <form onSubmit={handleSearch}>
        <SearchInput
          value={query}
          activeQuery={appliedQuery}
          onChange={(e) => setQuery(e.target.value)}
          onClear={handleClear}
          loading={isSearching}
          placeholder="Search by title, category, or conducting body..."
          className="mb-4"
        />
      </form>
      <ListFilterBar
        spec={RESULT_FILTERS}
        values={values}
        onToggle={toggle}
        onClearAll={clearAll}
        sort={{ options: RESULT_SORTS, value: sort, onChange: setSort }}
        className="mb-4"
      />
      <CacheBackedList<ResultWithAuthor>
        queryKey={queryKey}
        initialItems={isServerQuery ? results : undefined}
        keepPreviousOnKeyChange
        fetchPage={(cursor) =>
          getResults(
            appliedQuery,
            10,
            cursor,
            appliedValues,
            sort === DEFAULT_SORT ? undefined : sort,
          )
        }
        renderItem={(item) => (
          <ResultCard
            key={item.id}
            result={item}
            currentUserId={currentUserId}
          />
        )}
        className="grid gap-6"
        emptyMessage={listEmptyMessage(
          appliedQuery,
          "No exam notifications or results posted yet.",
          appliedCount > 0,
        )}
      />
    </div>
  );
}
