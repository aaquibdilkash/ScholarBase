"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import {
  JOURNAL_FINDER_MAX_ABSTRACT_CHARACTERS,
  JOURNAL_FINDER_MIN_ABSTRACT_CHARACTERS,
  JOURNAL_FINDER_MIN_SIMILARITY,
} from "@/constants/journal-finder";
import {
  getEvidencePapersByJournalIds,
  getJournalCardsByIds,
} from "@/app/actions/journals";
import { useAuthModal } from "@/components/interactions/AuthModal";
import { InfoTooltip } from "@/components/ui/InfoTooltip";
import { useFormDraft } from "@/hooks/useFormDraft";
import { useUser } from "@/hooks/useUser";
import { serializeFilterValues } from "@/lib/list-filters/parse";
import type { JournalFinderMatch } from "@/lib/semantic/journal-finder";
import { useJournalFinderResults } from "./JournalFinderResultsContext";

type FinderResponse = {
  success?: boolean;
  error?: string;
  results?: JournalFinderMatch[];
};

const JOURNAL_FINDER_MIN_CHARACTER_NOTE = `${JOURNAL_FINDER_MIN_ABSTRACT_CHARACTERS}–${JOURNAL_FINDER_MAX_ABSTRACT_CHARACTERS.toLocaleString()} characters. `;

export function JournalFinder({
  searchBar,
  filterBar,
}: {
  searchBar?: ReactNode;
  filterBar?: ReactNode;
} = {}) {
  const [draftFields, updateDraftField, resetDraft, isDraftRestored] =
    useFormDraft("journal-finder-abstract-v1", { abstract: "" });
  const abstract = draftFields.abstract;
  const {
    results,
    setResults,
    setMatchScores,
    setMatchReasons,
    setEvidencePapers,
    setIsLowConfidence,
    clearMatchResults,
    sharedFilters,
  } = useJournalFinderResults();
  const { user } = useUser();
  const { openAuthModal } = useAuthModal();
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [submittedFilterKey, setSubmittedFilterKey] = useState("");

  const filterKey = serializeFilterValues(sharedFilters);
  // Filters are applied on submit only, so changing them after a search must
  // not silently narrow or re-run the matches.
  const filtersChanged = results !== null && filterKey !== submittedFilterKey;

  const handleClearDraft = () => {
    resetDraft();
    clearMatchResults();
    setError(null);
    setSubmittedFilterKey("");
  };

  async function submitAbstract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }

    setError(null);
    clearMatchResults();
    setIsLoading(true);
    setSubmittedFilterKey(filterKey);

    try {
      const response = await fetch("/api/journal-finder/find-by-abstract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ abstract, filters: sharedFilters }),
      });
      if (response.status === 401) {
        openAuthModal();
        return;
      }
      const payload = (await response.json()) as FinderResponse;

      if (!response.ok || !payload.success || !Array.isArray(payload.results)) {
        setError(payload.error || "We couldn’t match this abstract right now.");
        return;
      }

      const scoresById: Record<string, number> = {};
      const reasonsById: Record<string, string> = {};
      let bestSimilarity: number | null = null;
      for (const match of payload.results) {
        if (typeof match.similarity === "number" && Number.isFinite(match.similarity)) {
          scoresById[match.id] = match.similarity;
          if (bestSimilarity === null || match.similarity > bestSimilarity) {
            bestSimilarity = match.similarity;
          }
        }
        if (typeof match.matchReason === "string" && match.matchReason.trim()) {
          reasonsById[match.id] = match.matchReason.trim();
        }
      }

      const matchedIds = payload.results.map((journal) => journal.id);
      const [journals, evidenceById] = await Promise.all([
        getJournalCardsByIds(matchedIds),
        getEvidencePapersByJournalIds(matchedIds).catch(() => ({})),
      ]);
      setMatchScores(scoresById);
      setMatchReasons(reasonsById);
      setEvidencePapers(evidenceById);
      setIsLowConfidence(
        bestSimilarity !== null && bestSimilarity < JOURNAL_FINDER_MIN_SIMILARITY,
      );
      setResults(journals);
    } catch {
      setError(
        "We couldn’t reach Journal Finder. Check your connection and try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="mb-6 space-y-3">
      <div className="sb-card space-y-4 p-4 sm:p-6">
        <form onSubmit={submitAbstract} className="space-y-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="journal-finder-abstract"
              className="font-semibold text-slate-900 dark:text-slate-100"
            >
              Paper abstract
            </label>
            <InfoTooltip message="We compare your abstract with journal scope and subject metadata to rank potential matches. Your draft is saved only in this browser; the abstract is sent to ScholarBase only when you search." />
          </div>
          <textarea
            id="journal-finder-abstract"
            value={abstract}
            onChange={(event) =>
              updateDraftField(
                "abstract",
                event.target.value.slice(
                  0,
                  JOURNAL_FINDER_MAX_ABSTRACT_CHARACTERS,
                ),
              )
            }
            maxLength={JOURNAL_FINDER_MAX_ABSTRACT_CHARACTERS}
            minLength={JOURNAL_FINDER_MIN_ABSTRACT_CHARACTERS}
            required
            rows={6}
            placeholder="Paste your paper’s abstract here…"
            className="w-full resize-y rounded-xl border border-slate-300 bg-white p-3 text-sm leading-6 text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-900"
            aria-describedby="journal-finder-guidance journal-finder-count"
          />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
              <p
                id="journal-finder-guidance"
                className="text-xs text-slate-500 dark:text-slate-400"
              >
                {JOURNAL_FINDER_MIN_CHARACTER_NOTE}
                {isDraftRestored && abstract
                  ? "Draft saved in this browser until cleared."
                  : "Your draft stays in this browser and is sent only when you search."}
              </p>
              <div className="flex items-center gap-3">
                <span
                  id="journal-finder-count"
                  className="text-xs tabular-nums text-slate-500"
                  aria-live="polite"
                >
                  {abstract.length.toLocaleString()} /{" "}
                  {JOURNAL_FINDER_MAX_ABSTRACT_CHARACTERS.toLocaleString()}
                </span>
                {abstract && (
                  <button
                    type="button"
                    onClick={handleClearDraft}
                    className="text-xs font-medium text-slate-600 underline-offset-2 hover:underline dark:text-slate-300"
                  >
                    Clear draft
                  </button>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={
                isLoading ||
                abstract.trim().length < JOURNAL_FINDER_MIN_ABSTRACT_CHARACTERS
              }
              className="sb-button-primary shrink-0 whitespace-nowrap px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isLoading
                ? "Finding matches…"
                : results !== null
                  ? "Search again"
                  : "Find journals"}
            </button>
          </div>
        </form>

        {(searchBar || filterBar) && (
          <div className="space-y-3 border-t border-slate-200/80 pt-4 dark:border-slate-800">
            {searchBar}
            {filterBar}
          </div>
        )}
      </div>

      {filtersChanged && (
        <p
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
        >
          Filters changed. Search again to apply them to your matches.
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
        >
          {error}
        </p>
      )}
    </div>
  );
}
