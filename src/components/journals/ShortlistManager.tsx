"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { Download, Scale } from "lucide-react";

import {
  getShortlistJournals,
  type ShortlistJournalRow,
} from "@/app/actions/journals";
import { ListSkeleton } from "@/components/cards/ListSkeleton";
import { JournalCard } from "@/components/journals/JournalCard";
import { CacheBackedList } from "@/components/layout/CacheBackedList";
import { SearchInput } from "@/components/ui/SearchInput";
import { ListFilterBar } from "@/components/ui/filters/ListFilterBar";
import { useListFilters } from "@/hooks/useListFilters";
import { useListSearch } from "@/hooks/useListSearch";
import { buildCsv, downloadCsv } from "@/lib/journal-export";
import { JOURNAL_FILTER_SPEC, JOURNAL_SORTS } from "@/lib/list-filters/journal";
import { serializeFilterValues } from "@/lib/list-filters/parse";
import { DEFAULT_SORT, type FilterValues } from "@/lib/list-filters/types";

const MAX_COMPARE = 5;
const PAGE_SIZE = 10;

export function ShortlistManager({
  initialItems,
  totalCount,
  currentUserId,
  initialQuery,
  initialFilters = {},
  initialSort,
}: {
  initialItems: ShortlistJournalRow[];
  totalCount: number;
  currentUserId: string;
  initialQuery?: string;
  initialFilters?: FilterValues;
  initialSort?: string;
}) {
  const queryClient = useQueryClient();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const { query, setQuery, appliedQuery, isDebouncing, handleSearch, handleClear } =
    useListSearch("/journal-finder/shortlists", initialQuery);
  const {
    values,
    appliedValues,
    appliedCount,
    toggle,
    clearAll,
    sort,
    setSort,
  } = useListFilters(
    JOURNAL_FILTER_SPEC,
    "/journal-finder/shortlists",
    initialFilters,
    {
      sorts: JOURNAL_SORTS,
      initialSort,
    },
  );

  const filterKey = serializeFilterValues(appliedValues);
  const queryKey = useMemo(
    () => ["journal-shortlists", currentUserId, appliedQuery, filterKey, sort] as const,
    [currentUserId, appliedQuery, filterKey, sort],
  );
  const isFetching = useIsFetching({ queryKey, exact: true }) > 0;
  const isSearching = isDebouncing || isFetching;
  const initialSortKey = initialSort || DEFAULT_SORT;
  const isServerQuery =
    appliedQuery === (initialQuery ?? "") &&
    filterKey === serializeFilterValues(initialFilters) &&
    sort === initialSortKey;

  const toggleSelect = (id: string) => {
    setSelectedIds((previous) => {
      if (previous.includes(id)) return previous.filter((item) => item !== id);
      if (previous.length >= MAX_COMPARE) return previous;
      return [...previous, id];
    });
  };

  const handleExport = () => {
    const loaded =
      queryClient.getQueryData<ShortlistJournalRow[]>(queryKey) ?? initialItems;
    const csv = buildCsv(
      [
        "Title",
        "Publisher",
        "ISSN",
        "Scopus",
        "WoS",
        "JCR IF",
        "JCR Quartile",
        "SJR Score",
        "SJR Quartile",
        "ABDC",
        "Open Access",
        "DOAJ",
        "APC",
        "Waiver",
        "Weeks to Publish",
        "Avg Rating",
        "Reviews",
      ],
      loaded.map((j) => [
        j.title,
        j.publisher ?? "",
        j.issn ?? j.printIssn ?? j.electronicIssn ?? "",
        j.scopusIndexStatus ?? "",
        j.wosIndex ?? "",
        j.jcrImpactFactor ?? "",
        j.jcrQuartile && j.jcrQuartile !== "NONE" ? j.jcrQuartile : "",
        j.sjrScore ?? "",
        j.sjrQuartile && j.sjrQuartile !== "NONE" ? j.sjrQuartile : "",
        j.abdcRanking && j.abdcRanking !== "NONE"
          ? `${j.abdcRanking.replace("_STAR", "*")}${j.abdcYear ? ` (${j.abdcYear})` : ""}`
          : "",
        j.openAccess ?? "",
        j.openAlexDoajListed ? "Yes" : "",
        j.doajHasApc === false ? "No APC" : j.doajApcAmount ?? "",
        j.doajHasWaiverPolicy ? "Yes" : "",
        j.doajAverageWeeksToPublication ?? "",
        j.reviewCount && j.reviewCount > 0
          ? ((j.ratingSum ?? 0) / j.reviewCount).toFixed(1)
          : "",
        j.reviewCount ?? 0,
      ]),
    );
    downloadCsv("scholarbase-shortlist.csv", csv);
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleSearch}>
        <SearchInput
          value={query}
          activeQuery={appliedQuery}
          onChange={(e) => setQuery(e.target.value)}
          onClear={handleClear}
          loading={isSearching}
          placeholder="Search shortlist by title or ISSN..."
        />
      </form>

      <ListFilterBar
        spec={JOURNAL_FILTER_SPEC}
        values={values}
        onToggle={toggle}
        onClearAll={clearAll}
        sort={{
          options: JOURNAL_SORTS,
          value: sort,
          onChange: setSort,
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {totalCount.toLocaleString("en-US")} bookmarked journal
          {totalCount === 1 ? "" : "s"}. Select up to {MAX_COMPARE} to compare
          side by side.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="sb-button-soft inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export CSV
          </button>
          {selectedIds.length >= 2 ? (
            <Link
              prefetch={false}
              href={`/journal-finder/compare?ids=${encodeURIComponent(selectedIds.join(","))}`}
              className="sb-button-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm"
            >
              <Scale className="h-4 w-4" aria-hidden="true" />
              Compare ({selectedIds.length})
            </Link>
          ) : (
            <span className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-400 dark:border-slate-800 dark:text-slate-500">
              Select 2–{MAX_COMPARE} to compare
            </span>
          )}
        </div>
      </div>

      {isDebouncing ? (
        <ListSkeleton count={3} />
      ) : (
        <CacheBackedList<ShortlistJournalRow>
          queryKey={queryKey}
          initialItems={isServerQuery ? initialItems : undefined}
          chunkSize={PAGE_SIZE}
          showLoadMoreButton
          loadingSkeleton={<ListSkeleton count={3} />}
          getCursor={(rows) => rows[rows.length - 1]?.bookmarkId}
          fetchPage={(cursor) =>
            getShortlistJournals(PAGE_SIZE, cursor, appliedQuery, appliedValues, sort)
          }
          className="grid gap-6"
          emptyState={
            appliedCount > 0 || appliedQuery ? (
              <div className="rounded-[24px] border border-dashed border-slate-200 bg-white/80 px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900/60">
                <p className="font-medium text-slate-500 dark:text-slate-400">
                  No bookmarked journals match your search and filters.
                </p>
                <button
                  type="button"
                  onClick={clearAll}
                  className="mt-3 rounded-full border border-slate-300 px-4 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="sb-card space-y-3 p-6 text-center">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  You haven’t bookmarked any journals yet.
                </p>
                <Link
                  prefetch={false}
                  href="/journal-finder"
                  className="sb-button-primary inline-flex px-5 py-2.5 text-sm"
                >
                  Browse Journal Finder
                </Link>
              </div>
            )
          }
          renderItem={(journal) => {
            const checked = selectedIds.includes(journal.id);
            const disabled = !checked && selectedIds.length >= MAX_COMPARE;
            return (
              <div key={journal.id} className="space-y-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => toggleSelect(journal.id)}
                    aria-label={`Select ${journal.title} for comparison`}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500/40 disabled:opacity-40 dark:border-slate-600 dark:bg-slate-800"
                  />
                  {checked ? "Selected for comparison" : "Select to compare"}
                </label>
                <JournalCard journal={journal} currentUserId={currentUserId} />
              </div>
            );
          }}
        />
      )}
    </div>
  );
}
