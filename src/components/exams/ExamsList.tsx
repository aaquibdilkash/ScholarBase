"use client";

import { useMemo } from "react";
import { useIsFetching } from "@tanstack/react-query";
import { useListSearch } from "@/hooks/useListSearch";
import { useListFilters } from "@/hooks/useListFilters";
import { listEmptyMessage } from "@/lib/list-search";
import { EXAM_FILTERS, EXAM_SORTS } from "@/lib/list-filters/modules";
import { serializeFilterValues } from "@/lib/list-filters/parse";
import { DEFAULT_SORT, type FilterValues } from "@/lib/list-filters/types";
import { SearchInput } from "@/components/ui/SearchInput";
import { ListFilterBar } from "@/components/ui/filters/ListFilterBar";
import { ExamCard } from "./ExamCard";
import type { ExamWithAuthor } from "@/types/cards";
import { CacheBackedList } from "@/components/layout/CacheBackedList";
import { getExams } from "@/app/actions/exams";
import { EXAMS_BASE_PATH } from "@/lib/exams/routes";

export function ExamsList({
  exams,
  currentUserId,
  initialQuery,
  initialFilters,
  initialSort,
}: {
  exams: ExamWithAuthor[];
  currentUserId?: string;
  initialQuery?: string;
  initialFilters: FilterValues;
  initialSort: string;
}) {
  const { query, setQuery, appliedQuery, isDebouncing, handleSearch, handleClear } = useListSearch(
    EXAMS_BASE_PATH,
    initialQuery,
  );
  const { values, appliedValues, appliedCount, sort, setSort, toggle, clearAll } =
    useListFilters(EXAM_FILTERS, EXAMS_BASE_PATH, initialFilters, {
      sorts: EXAM_SORTS,
      initialSort,
    });
  const filterKey = serializeFilterValues(appliedValues);
  const queryKey = useMemo(
    () => ["exams", appliedQuery, filterKey, sort] as const,
    [appliedQuery, filterKey, sort],
  );
  const isFetching = useIsFetching({ queryKey, exact: true }) > 0;
  const isSearching = isDebouncing || isFetching;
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
        spec={EXAM_FILTERS}
        values={values}
        onToggle={toggle}
        onClearAll={clearAll}
        sort={{ options: EXAM_SORTS, value: sort, onChange: setSort }}
        className="mb-4"
      />
      <CacheBackedList<ExamWithAuthor>
        queryKey={queryKey}
        initialItems={isServerQuery ? exams : undefined}
        keepPreviousOnKeyChange
        fetchPage={(cursor) =>
          getExams(
            appliedQuery,
            10,
            cursor,
            appliedValues,
            sort === DEFAULT_SORT ? undefined : sort,
          )
        }
        renderItem={(item) => (
          <ExamCard
            key={item.id}
            exam={item}
            currentUserId={currentUserId}
          />
        )}
        className="grid gap-6"
        emptyMessage={listEmptyMessage(
          appliedQuery,
          "No exam updates posted yet.",
          appliedCount > 0,
        )}
      />
    </div>
  );
}
