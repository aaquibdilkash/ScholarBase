"use client";

import { useMemo, useState } from "react";
import { useIsFetching } from "@tanstack/react-query";
import { useListSearch } from "@/hooks/useListSearch";
import { listEmptyMessage } from "@/lib/list-search";
import { SearchInput } from "@/components/ui/SearchInput";
import { ListFilterBar } from "@/components/ui/filters/ListFilterBar";
import { SURVEY_FILTERS, SURVEY_SORTS } from "@/lib/list-filters/modules";
import type { FilterValues } from "@/lib/list-filters/types";
import { SurveyCard } from "./SurveyCard";
import type { SurveyWithAuthor } from "@/types/cards";
import { CacheBackedList } from "@/components/layout/CacheBackedList";
import { getFilteredSurveys, getSurveys } from "@/app/actions/surveys";

export function SurveysList({
  surveys,
  currentUserId,
  initialQuery,
}: {
  surveys: SurveyWithAuthor[];
  currentUserId?: string;
  initialQuery?: string;
}) {
  const { query, setQuery, appliedQuery, isDebouncing, handleSearch, handleClear } = useListSearch(
    "/surveys",
    initialQuery,
  );
  const [filterValues, setFilterValues] = useState<FilterValues>({});
  const [sort, setSort] = useState<"newest" | "responses">("newest");
  const [scope, setScope] = useState<"all" | "mine">("all");

  const hasActiveFilters =
    scope === "mine" ||
    sort !== "newest" ||
    (filterValues.status?.length ?? 0) > 0 ||
    (filterValues.privacy?.length ?? 0) > 0 ||
    (filterValues.data?.length ?? 0) > 0;

  const filterKey = JSON.stringify({ filterValues, sort, scope });
  const queryKey = useMemo(
    () => ["surveys", appliedQuery, filterKey] as const,
    [appliedQuery, filterKey],
  );
  const isFetching = useIsFetching({ queryKey, exact: true }) > 0;
  const isSearching = isDebouncing || isFetching;
  const isServerQuery = appliedQuery === (initialQuery ?? "") && !hasActiveFilters;

  const toggleFilter = (key: string, value: string) => {
    setFilterValues((prev) => {
      const current = prev[key] ?? [];
      const next = current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value];
      return { ...prev, [key]: next };
    });
  };

  const clearAllFilters = () => {
    setFilterValues({});
    setSort("newest");
    setScope("all");
  };

  return (
    <div>
      <form onSubmit={handleSearch}>
        <SearchInput
          value={query}
          activeQuery={appliedQuery}
          onChange={(e) => setQuery(e.target.value)}
          onClear={handleClear}
          loading={isSearching}
          placeholder="Search surveys by title or description..."
          className="mb-3"
        />
      </form>
      <ListFilterBar
        spec={SURVEY_FILTERS}
        values={filterValues}
        onToggle={toggleFilter}
        onClearAll={clearAllFilters}
        sort={{
          options: SURVEY_SORTS,
          value: sort,
          onChange: (value) => setSort(value === "responses" ? "responses" : "newest"),
        }}
        trailing={
          currentUserId ? (
            <button
              type="button"
              onClick={() => setScope((prev) => (prev === "mine" ? "all" : "mine"))}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                scope === "mine"
                  ? "bg-blue-600 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              }`}
            >
              My Surveys
            </button>
          ) : null
        }
        className="mb-4"
      />
      <CacheBackedList<SurveyWithAuthor>
        queryKey={queryKey}
        initialItems={isServerQuery ? surveys : undefined}
        keepPreviousOnKeyChange={!hasActiveFilters}
        fetchPage={(cursor) =>
          hasActiveFilters
            ? getFilteredSurveys({
                q: appliedQuery,
                limit: 10,
                cursor,
                scope,
                status: filterValues.status,
                privacy: filterValues.privacy,
                openDataOnly: (filterValues.data?.length ?? 0) > 0,
                sort,
              })
            : getSurveys(appliedQuery, 10, cursor)
        }
        renderItem={(item) => (
          <SurveyCard
            key={(item as SurveyWithAuthor).id}
            survey={item as SurveyWithAuthor}
            currentUserId={currentUserId}
          />
        )}
        className="grid gap-6"
        emptyMessage={
          scope === "mine"
            ? "You haven't created any surveys matching these filters yet."
            : hasActiveFilters
              ? "No surveys match the selected filters."
              : listEmptyMessage(appliedQuery, "No research surveys created yet.")
        }
      />
    </div>
  );
}
