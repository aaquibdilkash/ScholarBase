"use client";

import { useState } from "react";
import { SearchInput } from "@/components/ui/SearchInput";
import { ListFilterBar } from "@/components/ui/filters/ListFilterBar";
import { useListSearch } from "@/hooks/useListSearch";
import { useListFilters } from "@/hooks/useListFilters";
import { listEmptyMessage } from "@/lib/list-search";
import { ADMISSION_FILTERS, ADMISSION_SORTS } from "@/lib/list-filters/modules";
import { serializeFilterValues } from "@/lib/list-filters/parse";
import { DEFAULT_SORT, type FilterValues } from "@/lib/list-filters/types";
import { AdmissionCard } from "./AdmissionCard";
import type { AdmissionWithAuthor } from "@/types/cards";
import { AppendMoreList } from "@/components/layout/AppendMoreList";
import { getAdmissions } from "@/app/actions/admissions";

export function AdmissionsList({
  admissions,
  currentUserId,
  initialQuery,
  initialFilters,
  initialSort,
}: {
  admissions: AdmissionWithAuthor[];
  currentUserId?: string;
  initialQuery?: string;
  initialFilters: FilterValues;
  initialSort: string;
}) {
  const { query, setQuery, appliedQuery, isDebouncing, handleSearch, handleClear } =
    useListSearch("/admissions", initialQuery);
  const {
    values,
    appliedValues,
    appliedCount,
    sort,
    setSort,
    toggle,
    clearAll,
  } = useListFilters(ADMISSION_FILTERS, "/admissions", initialFilters, {
    sorts: ADMISSION_SORTS,
    initialSort,
  });
  // `AppendMoreList` owns its own fetches (no React Query), so the first-page
  // request reports back here to drive the search bar's spinner.
  const [isLoadingResults, setIsLoadingResults] = useState(false);
  const isSearching = isDebouncing || isLoadingResults;
  // Any change to term, filters, or ordering is a new list.
  const reloadToken = `${appliedQuery}|${serializeFilterValues(appliedValues)}|${sort}`;

  return (
    <div>
      <form onSubmit={handleSearch}>
        <SearchInput
          value={query}
          activeQuery={appliedQuery}
          onChange={(e) => setQuery(e.target.value)}
          onClear={handleClear}
          loading={isSearching}
          placeholder="Search by university or department..."
          className="mb-4"
        />
      </form>
      <ListFilterBar
        spec={ADMISSION_FILTERS}
        values={values}
        onToggle={toggle}
        onClearAll={clearAll}
        sort={{
          options: ADMISSION_SORTS,
          value: sort,
          onChange: setSort,
        }}
        className="mb-4"
      />
      <AppendMoreList<AdmissionWithAuthor>
        initialItems={admissions}
        reloadToken={reloadToken}
        keepItemsWhileReloading
        // Viewer identity is resolved server-side inside the action; the
        // client never sends a userId.
        loadMore={async (cursor) => {
          if (cursor === undefined) setIsLoadingResults(true);
          try {
            return await getAdmissions(
              appliedQuery,
              10,
              cursor,
              appliedValues,
              sort === DEFAULT_SORT ? undefined : sort,
            );
          } finally {
            setIsLoadingResults(false);
          }
        }}
        renderItem={(item, { index }) => (
          <AdmissionCard
            key={item.id}
            admission={item}
            currentUserId={currentUserId}
            priority={index === 0}
          />
        )}
        className="grid gap-6"
        emptyMessage={listEmptyMessage(
          appliedQuery,
          "No admissions posted yet.",
          appliedCount > 0,
        )}
      />
    </div>
  );
}
