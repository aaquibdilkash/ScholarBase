"use client";

import { useMemo } from "react";
import { useIsFetching } from "@tanstack/react-query";
import { useListSearch } from "@/hooks/useListSearch";
import { useListFilters } from "@/hooks/useListFilters";
import { listEmptyMessage } from "@/lib/list-search";
import {
  ACADEMIC_POSITION_FILTERS,
  ACADEMIC_POSITION_SORTS,
} from "@/lib/list-filters/modules";
import { serializeFilterValues } from "@/lib/list-filters/parse";
import { DEFAULT_SORT, type FilterValues } from "@/lib/list-filters/types";
import { SearchInput } from "@/components/ui/SearchInput";
import { ListFilterBar } from "@/components/ui/filters/ListFilterBar";
import { AcademicPositionCard } from "./AcademicPositionCard";
import type { AcademicPositionWithAuthor } from "@/types/cards";
import { CacheBackedList } from "@/components/layout/CacheBackedList";
import { getAcademicPositions } from "@/app/actions/academic-positions";

export function AcademicPositionsList({
  positions,
  currentUserId,
  initialQuery,
  initialFilters,
  initialSort,
}: {
  positions: AcademicPositionWithAuthor[];
  currentUserId?: string;
  initialQuery?: string;
  initialFilters: FilterValues;
  initialSort: string;
}) {
  const { query, setQuery, appliedQuery, isDebouncing, handleSearch, handleClear } = useListSearch(
    "/academic-positions",
    initialQuery,
  );
  const { values, appliedValues, appliedCount, sort, setSort, toggle, clearAll } =
    useListFilters(ACADEMIC_POSITION_FILTERS, "/academic-positions", initialFilters, {
      sorts: ACADEMIC_POSITION_SORTS,
      initialSort,
    });
  const filterKey = serializeFilterValues(appliedValues);
  // Client-side search: the key tracks the applied term, filters, and ordering,
  // so a change fetches its own first page instead of remounting the page.
  const queryKey = useMemo(
    () => ["academicPositions", appliedQuery, filterKey, sort] as const,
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
          placeholder="Search by title or institution..."
          className="mb-4"
        />
      </form>
      <ListFilterBar
        spec={ACADEMIC_POSITION_FILTERS}
        values={values}
        onToggle={toggle}
        onClearAll={clearAll}
        sort={{ options: ACADEMIC_POSITION_SORTS, value: sort, onChange: setSort }}
        className="mb-4"
      />
      <CacheBackedList<AcademicPositionWithAuthor>
        queryKey={queryKey}
        initialItems={isServerQuery ? positions : undefined}
        keepPreviousOnKeyChange
        fetchPage={(cursor) =>
          getAcademicPositions(
            appliedQuery,
            10,
            cursor,
            appliedValues,
            sort === DEFAULT_SORT ? undefined : sort,
          )
        }
        renderItem={(position, index) => (
          <AcademicPositionCard
            key={position.id}
            academicPosition={position}
            currentUserId={currentUserId}
            priority={index === 0}
          />
        )}
        className="grid gap-6"
        emptyMessage={listEmptyMessage(
          appliedQuery,
          "No academic positions posted yet.",
          appliedCount > 0,
        )}
      />
    </div>
  );
}
