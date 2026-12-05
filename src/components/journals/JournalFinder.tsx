"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import {
  JOURNAL_FINDER_MAX_ABSTRACT_CHARACTERS,
  JOURNAL_FINDER_MIN_ABSTRACT_CHARACTERS,
} from "@/constants/journal-finder";
import { InfoTooltip } from "@/components/ui/InfoTooltip";
import { SafeExternalLink } from "@/components/ui/SafeExternalLink";
import { useFormDraft } from "@/hooks/useFormDraft";
import type { JournalFinderMatch } from "@/lib/semantic/journal-finder";

type FinderResponse = {
  success?: boolean;
  error?: string;
  results?: JournalFinderMatch[];
};

function sourceLabel(value: string): string {
  return value.replaceAll("_", " ");
}

export function JournalFinder() {
  const [draftFields, updateDraftField, resetDraft, isDraftRestored] = useFormDraft(
    "journal-finder-abstract-v1",
    { abstract: "" },
  );
  const abstract = draftFields.abstract;
  const [results, setResults] = useState<JournalFinderMatch[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function submitAbstract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setResults(null);
    setIsLoading(true);

    try {
      const response = await fetch("/api/journal-finder/find-by-abstract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ abstract }),
      });
      const payload = (await response.json()) as FinderResponse;

      if (!response.ok || !payload.success || !Array.isArray(payload.results)) {
        setError(payload.error || "We couldn’t match this abstract right now.");
        return;
      }

      setResults(payload.results);
    } catch {
      setError("We couldn’t reach Journal Finder. Check your connection and try again.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <form
        onSubmit={submitAbstract}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6"
      >
        <div className="mb-2 flex items-center gap-2">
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
              event.target.value.slice(0, JOURNAL_FINDER_MAX_ABSTRACT_CHARACTERS),
            )
          }
          maxLength={JOURNAL_FINDER_MAX_ABSTRACT_CHARACTERS}
          minLength={JOURNAL_FINDER_MIN_ABSTRACT_CHARACTERS}
          required
          rows={7}
          placeholder="Paste your paper’s abstract here…"
          className="w-full resize-y rounded-xl border border-slate-300 bg-white p-3 text-sm leading-6 text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-900"
          aria-describedby="journal-finder-guidance journal-finder-count"
        />
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p
            id="journal-finder-guidance"
            className="text-xs text-slate-500 dark:text-slate-400"
          >
            {JOURNAL_FINDER_MIN_ABSTRACT_CHARACTERS}–{JOURNAL_FINDER_MAX_ABSTRACT_CHARACTERS.toLocaleString()} characters.{" "}
            {isDraftRestored && abstract
              ? "Draft saved in this browser until cleared."
              : "Your draft stays in this browser and is sent only when you search."}
          </p>
          <div className="flex items-center justify-between gap-4 sm:justify-end">
            <span
              id="journal-finder-count"
              className="text-xs tabular-nums text-slate-500"
              aria-live="polite"
            >
              {abstract.length.toLocaleString()} / {JOURNAL_FINDER_MAX_ABSTRACT_CHARACTERS.toLocaleString()}
            </span>
            {abstract && (
              <button
                type="button"
                onClick={resetDraft}
                className="text-xs font-medium text-slate-600 underline-offset-2 hover:underline dark:text-slate-300"
              >
                Clear draft
              </button>
            )}
            <button
              type="submit"
              disabled={
                isLoading ||
                abstract.trim().length < JOURNAL_FINDER_MIN_ABSTRACT_CHARACTERS
              }
              className="sb-button-primary whitespace-nowrap px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isLoading ? "Finding matches…" : "Find journals"}
            </button>
          </div>
        </div>
      </form>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
        >
          {error}
        </p>
      )}

      {results !== null && (
        <section
          aria-labelledby="journal-finder-results-heading"
          aria-live="polite"
          className="space-y-3"
        >
          <div>
            <h2
              id="journal-finder-results-heading"
              className="text-xl font-semibold text-slate-950 dark:text-slate-50"
            >
              Potential journal matches
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Ranked by similarity between your abstract and available journal
              scope and subject information. Subject signals below show what is
              available for each journal, not a guarantee of acceptance.
            </p>
          </div>

          {results.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              No journals with complete matching information are ready yet.
              Please try again after the journal catalogue has been refreshed.
            </p>
          ) : (
            <ol className="space-y-3">
              {results.map((journal, index) => {
                const subjectTags = [
                  journal.subjectArea,
                  ...(journal.doajSubjects?.split(/[;,|]/u) ?? []),
                  ...(journal.doajKeywords?.split(/[;,|]/u) ?? []),
                  ...journal.jcrDisciplines,
                  ...journal.scopusSubjectAreas,
                  ...journal.scimagoCategories,
                  ...journal.scimagoAreas,
                ]
                  .filter((value): value is string => Boolean(value?.trim()))
                  .map((value) => value.trim())
                  .filter((value, position, values) => values.indexOf(value) === position)
                  .slice(0, 6);

                return (
                  <li
                    key={journal.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-xs font-medium uppercase tracking-wide text-blue-700 dark:text-blue-300">
                          Match {index + 1}
                        </p>
                        <h3 className="mt-1 break-words text-lg font-semibold text-slate-950 dark:text-slate-50">
                          <Link
                            href={`/journal-finder/${journal.id}`}
                            className="hover:text-blue-700 hover:underline dark:hover:text-blue-300"
                          >
                            {journal.title}
                          </Link>
                        </h3>
                        {journal.publisher && (
                          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                            {journal.publisher}
                          </p>
                        )}
                      </div>
                      <SafeExternalLink
                        url={journal.website}
                        className="text-sm font-medium text-blue-700 hover:underline dark:text-blue-300"
                      >
                        Journal website
                      </SafeExternalLink>
                    </div>

                    {journal.about && (
                      <p className="mt-3 line-clamp-3 text-sm leading-6 text-slate-700 dark:text-slate-300">
                        {journal.about}
                      </p>
                    )}

                    {subjectTags.length > 0 && (
                      <div className="mt-3">
                        <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                          Available subject signals
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {subjectTags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      {journal.jcrImpactFactor !== null && (
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                          JCR IF {journal.jcrImpactFactor}
                          {journal.jcrYear ? ` · ${journal.jcrYear}` : ""}
                        </span>
                      )}
                      {journal.jcrQuartile !== "NONE" && (
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                          JCR {journal.jcrQuartile}
                          {journal.jcrYear ? ` · ${journal.jcrYear}` : ""}
                        </span>
                      )}
                      {journal.sjrScore !== null && (
                        <span className="rounded-full bg-orange-50 px-2.5 py-1 text-orange-800 dark:bg-orange-500/10 dark:text-orange-300">
                          SJR {journal.sjrScore}
                          {journal.sjrYear ? ` · ${journal.sjrYear}` : ""}
                        </span>
                      )}
                      {journal.sjrQuartile !== "NONE" && (
                        <span className="rounded-full bg-orange-50 px-2.5 py-1 text-orange-800 dark:bg-orange-500/10 dark:text-orange-300">
                          SJR {journal.sjrQuartile}
                          {journal.sjrYear ? ` · ${journal.sjrYear}` : ""}
                        </span>
                      )}
                      {journal.scopusIndexStatus === "VERIFIED" && (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                          Scopus indexed
                          {journal.scopusDataVersion
                            ? ` · ${journal.scopusDataVersion}`
                            : ""}
                        </span>
                      )}
                      {journal.scopusIndexStatus === "STALE" && (
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                          Formerly covered by Scopus
                        </span>
                      )}
                      {journal.abdcRanking !== "NONE" && (
                        <span className="rounded-full bg-purple-50 px-2.5 py-1 text-purple-800 dark:bg-purple-500/10 dark:text-purple-300">
                          ABDC {sourceLabel(journal.abdcRanking)}
                          {journal.abdcYear ? ` · ${journal.abdcYear}` : ""}
                        </span>
                      )}
                      {journal.openAlexDoajListed && (
                        <span className="rounded-full bg-teal-50 px-2.5 py-1 text-teal-800 dark:bg-teal-500/10 dark:text-teal-300">
                          DOAJ listed
                        </span>
                      )}
                      {journal.doajHasApc !== null && (
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          DOAJ:{" "}
                          {journal.doajHasApc
                            ? `APC listed${journal.doajApcAmount ? ` (${journal.doajApcAmount})` : ""}`
                            : "No APC listed"}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
            These are discovery suggestions, not acceptance predictions.
            Confirm the journal’s current aims, scope, fees, and submission
            requirements with its publisher before submitting.
          </p>
        </section>
      )}
    </div>
  );
}
