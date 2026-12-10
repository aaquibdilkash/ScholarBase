"use client";

import { useMemo } from "react";
import { useIsFetching } from "@tanstack/react-query";
import { useListSearch } from "@/hooks/useListSearch";
import { useListFilters } from "@/hooks/useListFilters";
import { listEmptyMessage } from "@/lib/list-search";
import { SearchInput } from "@/components/ui/SearchInput";
import { ResearchGrantCard } from "./ResearchGrantCard";
import type { ResearchGrantWithAuthor } from "@/types/cards";
import { CacheBackedList } from "@/components/layout/CacheBackedList";
import { getResearchGrants } from "@/app/actions/grants";
import { RESEARCH_GRANT_FILTERS, RESEARCH_GRANT_SORTS } from "@/lib/list-filters/modules";
import { serializeFilterValues } from "@/lib/list-filters/parse";
import { DEFAULT_SORT, type FilterValues } from "@/lib/list-filters/types";
import { ListFilterBar } from "@/components/ui/filters/ListFilterBar";

export function ResearchGrantsList({
  grants,
  currentUserId,
  initialQuery,
  initialFilters,
  initialSort,
}: {
  grants: ResearchGrantWithAuthor[];
  currentUserId?: string;
  initialQuery?: string;
  initialFilters: FilterValues;
  initialSort: string;
}) {
  const { query, setQuery, appliedQuery, isDebouncing, handleSearch, handleClear } = useListSearch(
    "/grants",
    initialQuery,
  );
  const { values, appliedValues, sort, setSort, toggle, clearAll } =
    useListFilters(RESEARCH_GRANT_FILTERS, "/grants", initialFilters, {
      sorts: RESEARCH_GRANT_SORTS,
      initialSort,
    });
  const filterKey = serializeFilterValues(appliedValues);
  // Client-side search: the key tracks the applied term, filters, and ordering,
  // so a change fetches its own first page instead of remounting the page.
  const queryKey = useMemo(
    () => ["grants", appliedQuery, filterKey, sort] as const,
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
          placeholder="Search by title, amount, or description..."
          className="mb-4"
        />
      </form>
      <ListFilterBar
        spec={RESEARCH_GRANT_FILTERS}
        values={values}
        onToggle={toggle}
        onClearAll={clearAll}
        sort={{ options: RESEARCH_GRANT_SORTS, value: sort, onChange: setSort }}
        className="mb-4"
      />
      <CacheBackedList<ResearchGrantWithAuthor>
        queryKey={queryKey}
        initialItems={isServerQuery ? grants : undefined}
        keepPreviousOnKeyChange
        fetchPage={(cursor) =>
          getResearchGrants(
            appliedQuery,
            10,
            cursor,
            appliedValues,
            sort === DEFAULT_SORT ? undefined : sort,
          )
        }
        renderItem={(grant) => (
          <ResearchGrantCard
            key={(grant as ResearchGrantWithAuthor).id}
            grant={grant as ResearchGrantWithAuthor}
            currentUserId={currentUserId}
          />
        )}
        className="grid gap-6"
        emptyMessage={listEmptyMessage(
          appliedQuery,
          "No research grants added yet.",
        )}
      />
    </div>
  );
}
