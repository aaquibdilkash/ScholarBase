"use client";

import { useMemo, useState } from "react";
import { useIsFetching } from "@tanstack/react-query";
import { useListSearch } from "@/hooks/useListSearch";
import { listEmptyMessage } from "@/lib/list-search";
import { SearchInput } from "@/components/ui/SearchInput";
import { SurveyCard } from "./SurveyCard";
import type { SurveyWithAuthor } from "@/types/cards";
import { CacheBackedList } from "@/components/layout/CacheBackedList";
import { getSurveys } from "@/app/actions/surveys";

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
  // Client-side search: the key tracks the applied term, so a new term fetches
  // its own first page instead of navigating and remounting the page.
  const queryKey = useMemo(
    () => ["surveys", appliedQuery] as const,
    [appliedQuery],
  );
  const isFetching = useIsFetching({ queryKey, exact: true }) > 0;
  const isSearching = isDebouncing || isFetching;
  // Only the server-rendered term has data to seed the cache with.
  const [statusFilter, setStatusFilter] = useState<"ALL" | "OPEN" | "CLOSED" | "OPEN_DATA" | "MINE">("ALL");
  const isServerQuery = appliedQuery === (initialQuery ?? "");
  const matchesFilter = (survey: SurveyWithAuthor) => {
    if (statusFilter === "OPEN") return survey.status === "OPEN";
    if (statusFilter === "CLOSED") return survey.status === "CLOSED";
    if (statusFilter === "OPEN_DATA") return Boolean(survey.shareData);
    if (statusFilter === "MINE") return Boolean(currentUserId && survey.authorId === currentUserId);
    return true;
  };
  const filteredServerSurveys = surveys.filter(matchesFilter);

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
      <div className="mb-4 flex flex-wrap gap-2">
        {(
          [
            { key: "ALL", label: "All" },
            { key: "OPEN", label: "Open" },
            { key: "CLOSED", label: "Closed" },
            { key: "OPEN_DATA", label: "Open Data" },
            ...(currentUserId ? ([{ key: "MINE", label: "My Surveys" }] as const) : []),
          ] as const
        ).map((pill) => (
          <button
            key={pill.key}
            type="button"
            onClick={() => setStatusFilter(pill.key)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              statusFilter === pill.key
                ? "bg-blue-600 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>
      {statusFilter !== "ALL" && isServerQuery && filteredServerSurveys.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300">
          No loaded surveys match this filter yet.
        </div>
      ) : (
        <CacheBackedList<SurveyWithAuthor>
          queryKey={queryKey}
          initialItems={isServerQuery ? surveys : undefined}
          keepPreviousOnKeyChange
          fetchPage={(cursor) => getSurveys(appliedQuery, 10, cursor)}
          renderItem={(item) => {
            const survey = item as SurveyWithAuthor;
            if (!matchesFilter(survey)) return null;
            return (
              <SurveyCard
                key={survey.id}
                survey={survey}
                currentUserId={currentUserId}
              />
            );
          }}
          className="grid gap-6"
          emptyMessage={listEmptyMessage(appliedQuery, "No research surveys created yet.")}
        />
      )}
    </div>
  );
}
