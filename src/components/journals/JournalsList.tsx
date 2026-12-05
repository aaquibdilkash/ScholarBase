"use client";

import { useMemo } from "react";
import { useIsFetching } from "@tanstack/react-query";
import { useListSearch } from "@/hooks/useListSearch";
import { listEmptyMessage } from "@/lib/list-search";
import { SearchInput } from "@/components/ui/SearchInput";
import { JournalCard } from "./JournalCard";
import type { JournalWithAuthor } from "@/types/cards";
import { CacheBackedList } from "@/components/layout/CacheBackedList";
import { getJournals } from "@/app/actions/journals";
import { useJournalFinderResults } from "./JournalFinderResultsContext";

export function JournalsList({
  journals,
  currentUserId,
  initialQuery,
}: {
  journals: JournalWithAuthor[];
  currentUserId?: string;
  initialQuery?: string;
}) {
  const { query, setQuery, appliedQuery, isDebouncing, handleSearch, handleClear } = useListSearch(
    "/journal-finder",
    initialQuery,
  );
  const { results, setResults } = useJournalFinderResults();
  // Client-side search: the key tracks the applied term, so a new term fetches
  // its own first page instead of navigating and remounting the page.
  const queryKey = useMemo(
    () => ["journals", appliedQuery] as const,
    [appliedQuery],
  );
  const isFetching = useIsFetching({ queryKey, exact: true }) > 0;
  const isSearching = isDebouncing || isFetching;
  // Only the server-rendered term has data to seed the cache with.
  const isServerQuery = appliedQuery === (initialQuery ?? "");

  return (
    <div>
      {results !== null ? (
        <section aria-labelledby="journal-directory-heading" aria-live="polite">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2
                id="journal-directory-heading"
                className="text-xl font-semibold text-slate-950 dark:text-slate-50"
              >
                Best matches for your abstract
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Ranked by similarity to available journal scope and subject
                information—not a prediction of acceptance.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setResults(null)}
              className="text-left text-sm font-medium text-blue-700 hover:underline dark:text-blue-300 sm:shrink-0"
            >
              Browse all journals
            </button>
          </div>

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
        <>
          <form onSubmit={handleSearch}>
            <SearchInput
              value={query}
              activeQuery={appliedQuery}
              onChange={(e) => setQuery(e.target.value)}
              onClear={handleClear}
              loading={isSearching}
              placeholder="Search by title or ISSN..."
              className="mb-4"
            />
          </form>
          <CacheBackedList<JournalWithAuthor>
            queryKey={queryKey}
            initialItems={isServerQuery ? journals : undefined}
            keepPreviousOnKeyChange
            fetchPage={(cursor) => getJournals(appliedQuery, 10, cursor)}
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
          />
        </>
      )}
    </div>
  );
}
