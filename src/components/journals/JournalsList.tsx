"use client";

import { useEffect, useMemo, useRef } from "react";
import { useIsFetching } from "@tanstack/react-query";
import { useListSearch } from "@/hooks/useListSearch";
import { useListFilters } from "@/hooks/useListFilters";
import { listEmptyMessage } from "@/lib/list-search";
import { JOURNAL_FILTER_SPEC, JOURNAL_SORTS } from "@/lib/list-filters/journal";
import { serializeFilterValues } from "@/lib/list-filters/parse";
import { DEFAULT_SORT, type FilterValues } from "@/lib/list-filters/types";
import { SearchInput } from "@/components/ui/SearchInput";
import { ListFilterBar } from "@/components/ui/filters/ListFilterBar";
import { JournalCard } from "./JournalCard";
import { JournalFinder } from "./JournalFinder";
import { ListSkeleton } from "@/components/cards/ListSkeleton";
import type { JournalWithAuthor } from "@/types/cards";
import { CacheBackedList } from "@/components/layout/CacheBackedList";
import { getJournals } from "@/app/actions/journals";
import { useJournalFinderResults } from "./JournalFinderResultsContext";

export function JournalsList({
  journals,
  totalJournalCount,
  currentUserId,
  initialQuery,
  initialFilters,
  initialSort,
}: {
  journals: JournalWithAuthor[];
  totalJournalCount?: number;
  currentUserId?: string;
  initialQuery?: string;
  initialFilters: FilterValues;
  initialSort?: string;
}) {
  const { query, setQuery, appliedQuery, isDebouncing, handleSearch, handleClear } = useListSearch(
    "/journal-finder",
    initialQuery,
  );
  const {
    values,
    appliedValues,
    appliedCount,
    toggle,
    clearAll,
    sort,
    setSort,
  } = useListFilters(JOURNAL_FILTER_SPEC, "/journal-finder", initialFilters, {
    sorts: JOURNAL_SORTS,
    initialSort,
  });
  const {
    results,
    matchScores,
    matchReasons,
    evidencePapers,
    isLowConfidence,
    clearMatchResults,
    sharedFilters,
    setSharedFilters,
    filterResetCount,
  } = useJournalFinderResults();

  const lastResetRef = useRef(filterResetCount);
  useEffect(() => {
    if (filterResetCount === lastResetRef.current) return;
    lastResetRef.current = filterResetCount;
    clearAll();
  }, [filterResetCount, clearAll]);

  // Keep the single shared filter state synced between the matcher summary and
  // the unified filter bar below.
  const valuesKey = serializeFilterValues(values);
  const sharedKey = serializeFilterValues(sharedFilters);
  useEffect(() => {
    if (valuesKey !== sharedKey) {
      setSharedFilters(values);
    }
  }, [values, valuesKey, sharedKey, setSharedFilters]);

  const filterKey = serializeFilterValues(appliedValues);
  const queryKey = useMemo(
    () => ["journals", appliedQuery, filterKey, sort] as const,
    [appliedQuery, filterKey, sort],
  );
  const isFetching = useIsFetching({ queryKey, exact: true }) > 0;
  const isSearching = isDebouncing || isFetching;
  const initialSortKey = initialSort || DEFAULT_SORT;
  // Only the server-rendered term, filter set, and sort have data to seed the cache.
  const isServerQuery =
    appliedQuery === (initialQuery ?? "") &&
    filterKey === serializeFilterValues(initialFilters) &&
    sort === initialSortKey;

  const handleSearchSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    if (results !== null) clearMatchResults();
    handleSearch(event);
  };

  const handleQueryChange = (nextQuery: string) => {
    if (results !== null && nextQuery.trim().length > 0) clearMatchResults();
    setQuery(nextQuery);
  };

  const handleSortChange = (nextSort: string) => {
    if (results !== null) clearMatchResults();
    setSort(nextSort);
  };

  return (
    <div>
      <JournalFinder
        searchBar={
          <form onSubmit={handleSearchSubmit}>
            <SearchInput
              value={query}
              activeQuery={appliedQuery}
              onChange={(e) => handleQueryChange(e.target.value)}
              onClear={handleClear}
              loading={isSearching}
              placeholder="Search by title or ISSN..."
            />
          </form>
        }
        filterBar={
          <div id="journal-finder-filter-bar" className="scroll-mt-24">
            <ListFilterBar
              spec={JOURNAL_FILTER_SPEC}
              values={values}
              onToggle={toggle}
              onClearAll={clearAll}
              sort={{
                options: JOURNAL_SORTS,
                value: sort,
                onChange: handleSortChange,
              }}
            />
          </div>
        }
      />

      {results !== null ? (
        <section aria-labelledby="journal-directory-heading" aria-live="polite">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2
                id="journal-directory-heading"
                className="text-xl font-semibold text-slate-950 dark:text-slate-50"
              >
                {isLowConfidence
                  ? "Closest available journals (low confidence)"
                  : "Best matches for your abstract"}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Ranked by similarity to available journal scope and subject
                information—not a prediction of acceptance.
              </p>
            </div>
            <button
              type="button"
              onClick={clearMatchResults}
              className="text-left text-sm font-medium text-blue-700 hover:underline dark:text-blue-300 sm:shrink-0"
            >
              Browse all journals
            </button>
          </div>

          {isLowConfidence && results.length > 0 && (
            <div
              role="status"
              className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
            >
              Low topical match in the current catalogue or filters. Try
              broadening your filters or including more discipline-specific
              keywords in your abstract.
            </div>
          )}

          {results.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              No journals with complete matching information are ready yet.
              Please try again after the journal catalogue has been refreshed.
            </p>
          ) : (
            <>
              <ul className="grid gap-6">
                {results.map((journal, index) => (
                  <JournalCard
                    key={journal.id}
                    journal={journal}
                    currentUserId={currentUserId}
                    matchRank={index + 1}
                    matchScore={matchScores[journal.id]}
                    matchReason={matchReasons[journal.id]}
                    evidencePapers={evidencePapers[journal.id]}
                    isLowConfidence={isLowConfidence}
                  />
                ))}
              </ul>
              <p className="mt-4 text-xs leading-5 text-slate-500 dark:text-slate-400">
                Confirm each journal’s current aims, scope, fees, and
                submission requirements with its publisher before submitting.
              </p>
            </>
          )}
        </section>
      ) : (
        <div className="space-y-3">
          {typeof totalJournalCount === "number" && totalJournalCount > 0 && (
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {appliedQuery || appliedCount > 0
                ? `Searching ~${totalJournalCount.toLocaleString("en-US")} journals in catalogue`
                : `~${totalJournalCount.toLocaleString("en-US")} journals in catalogue`}
            </p>
          )}
          <CacheBackedList<JournalWithAuthor>
            queryKey={queryKey}
            initialItems={isServerQuery ? journals : undefined}
            fetchPage={(cursor) =>
              getJournals(appliedQuery, 10, cursor, appliedValues, sort)
            }
            showLoadMoreButton
            loadingSkeleton={<ListSkeleton count={3} />}
            renderItem={(journal) => (
              <JournalCard
                key={journal.id}
                journal={journal}
                currentUserId={currentUserId}
              />
            )}
            className="grid gap-6"
            emptyMessage={listEmptyMessage(
              appliedQuery,
              "No journals posted yet.",
            )}
            emptyState={
              appliedCount > 0 ? (
                <div className="rounded-[24px] border border-dashed border-slate-200 bg-white/80 px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900/60">
                  <p className="font-medium text-slate-500 dark:text-slate-400">
                    {appliedQuery
                      ? "No journals match your search and filters."
                      : "No journals match these filters."}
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
          />
        </div>
      )}
    </div>
  );
}
