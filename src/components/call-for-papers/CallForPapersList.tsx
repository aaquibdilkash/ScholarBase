"use client";

import { useMemo } from "react";
import { useIsFetching } from "@tanstack/react-query";
import { useListSearch } from "@/hooks/useListSearch";
import { useListFilters } from "@/hooks/useListFilters";
import { listEmptyMessage } from "@/lib/list-search";
import {
  CALL_FOR_PAPER_FILTERS,
  CALL_FOR_PAPER_SORTS,
} from "@/lib/list-filters/modules";
import { serializeFilterValues } from "@/lib/list-filters/parse";
import { DEFAULT_SORT, type FilterValues } from "@/lib/list-filters/types";
import { SearchInput } from "@/components/ui/SearchInput";
import { ListFilterBar } from "@/components/ui/filters/ListFilterBar";
import { CallForPaperCard } from "./CallForPaperCard";
import type { CallForPaperWithAuthor } from "@/types/cards";
import { CacheBackedList } from "@/components/layout/CacheBackedList";
import { getCallForPapers } from "@/app/actions/call-for-papers";

export function CallForPapersList({
  callForPapers,
  currentUserId,
  initialQuery,
  initialFilters,
  initialSort,
}: {
  callForPapers: CallForPaperWithAuthor[];
  currentUserId?: string;
  initialQuery?: string;
  initialFilters: FilterValues;
  initialSort: string;
}) {
  const { query, setQuery, appliedQuery, isDebouncing, handleSearch, handleClear } = useListSearch(
    "/call-for-papers",
    initialQuery,
  );
  const { values, appliedValues, appliedCount, sort, setSort, toggle, clearAll } =
    useListFilters(CALL_FOR_PAPER_FILTERS, "/call-for-papers", initialFilters, {
      sorts: CALL_FOR_PAPER_SORTS,
      initialSort,
    });
  const filterKey = serializeFilterValues(appliedValues);
  // Client-side search: the key tracks the applied term, filters, and ordering,
  // so a change fetches its own first page instead of remounting the page.
  const queryKey = useMemo(
    () => ["callForPapers", appliedQuery, filterKey, sort] as const,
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
          placeholder="Search by title or location..."
          className="mb-4"
        />
      </form>
      <ListFilterBar
        spec={CALL_FOR_PAPER_FILTERS}
        values={values}
        onToggle={toggle}
        onClearAll={clearAll}
        sort={{ options: CALL_FOR_PAPER_SORTS, value: sort, onChange: setSort }}
        className="mb-4"
      />
      <CacheBackedList<CallForPaperWithAuthor>
        queryKey={queryKey}
        initialItems={isServerQuery ? callForPapers : undefined}
        keepPreviousOnKeyChange
        fetchPage={(cursor) =>
          getCallForPapers(
            appliedQuery,
            10,
            cursor,
            appliedValues,
            sort === DEFAULT_SORT ? undefined : sort,
          )
        }
        renderItem={(callForPaper, index) => (
          <CallForPaperCard
            key={callForPaper.id}
            callForPaper={callForPaper}
            currentUserId={currentUserId}
            priority={index === 0}
          />
        )}
        className="grid gap-6"
        emptyMessage={listEmptyMessage(
          appliedQuery,
          "No call for papers posted yet.",
          appliedCount > 0,
        )}
      />
    </div>
  );
}
