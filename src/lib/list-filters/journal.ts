/**
 * Journal Finder's filter surface.
 *
 * Kept as plain data so the catalogue bar, the URL parser, the Prisma `where`,
 * and the abstract matcher's SQL all read from the same definition. Every
 * option is backed by a source in the repository's `data/` folder:
 *
 *   Scopus indexing      ext_list_Oct_2026.xlsx
 *   Web of Science index wos-core_masterlistJournals-2024-03.csv
 *   JCR quartile         JCR_Journal_2026.xlsx
 *   SJR quartile         scimagojr 2025.csv
 *   ABDC tier            ABDC-JQL-2025-v3-210926.xlsx
 *   Open access          scimagojr 2025.csv (Open Access / Diamond)
 *
 * Scopus and WoS quartiles are deliberately absent: neither source file
 * carries them. Open access only offers tiers the source data can distinguish;
 * Gold vs Hybrid is not one of them.
 */
import { isSearchableQuery } from "@/lib/search-guard";
import type { FilterSpec, ListSortOption, FilterValues } from "./types";
import { andWhereClauses, buildFilterWhere } from "./where";

export const JOURNAL_SORTS = [
  { value: "newest", label: "Newest", orderBy: { createdAt: "desc" } },
  {
    value: "jcr",
    label: "JCR Impact Factor",
    orderBy: [{ jcrImpactFactor: "desc" }, { createdAt: "desc" }],
    where: () => ({ jcrImpactFactor: { not: null } }),
  },
  {
    value: "sjr",
    label: "SJR Score",
    orderBy: [{ sjrScore: "desc" }, { createdAt: "desc" }],
    where: () => ({ sjrScore: { not: null } }),
  },
  {
    value: "citescore",
    label: "CiteScore",
    orderBy: [{ citeScore: "desc" }, { createdAt: "desc" }],
    where: () => ({ citeScore: { not: null } }),
  },
  {
    value: "reviews",
    label: "Most reviewed",
    orderBy: [{ reviewCount: "desc" }, { createdAt: "desc" }],
  },
] as const satisfies readonly ListSortOption[];

export const JOURNAL_FILTER_SPEC = [
  {
    key: "scopus",
    label: "Scopus",
    column: "scopusIndexStatus",
    options: [
      { value: "VERIFIED", label: "Indexed" },
      { value: "STALE", label: "Formerly indexed" },
    ],
  },
  {
    key: "wos",
    label: "Web of Science",
    column: "wosIndex",
    options: [
      {
        // Only the primary index is stored, so per-index filtering would miss
        // journals whose primary differs. One option until that changes.
        value: "INDEXED",
        label: "Indexed",
        matches: ["SCIE", "SSCI", "AHCI", "ESCI"],
      },
    ],
  },
  {
    key: "jcr",
    label: "JCR",
    column: "jcrQuartile",
    options: [
      { value: "Q1", label: "Q1" },
      { value: "Q2", label: "Q2" },
      { value: "Q3", label: "Q3" },
      { value: "Q4", label: "Q4" },
    ],
  },
  {
    key: "sjr",
    label: "SJR",
    column: "sjrQuartile",
    options: [
      { value: "Q1", label: "Q1" },
      { value: "Q2", label: "Q2" },
      { value: "Q3", label: "Q3" },
      { value: "Q4", label: "Q4" },
    ],
  },
  {
    key: "abdc",
    label: "ABDC",
    column: "abdcRanking",
    options: [
      { value: "A_STAR", label: "A*", sqlValue: "A*" },
      { value: "A", label: "A" },
      { value: "B", label: "B" },
      { value: "C", label: "C" },
    ],
  },
  {
    key: "oa",
    label: "Journal open access",
    column: "openAccess",
    options: [
      {
        value: "OPEN",
        label: "All open access",
        description: "Matches Gold, Hybrid, and Diamond open access journals.",
        matches: ["GOLD", "HYBRID", "DIAMOND"],
      },
      {
        value: "GOLD",
        label: "Gold",
        description: "Open access journal (including DOAJ/SCImago OA entries).",
      },
      {
        value: "HYBRID",
        label: "Hybrid",
        description: "Subscription journal offering an open access option.",
      },
      {
        value: "DIAMOND",
        label: "Diamond",
        description: "Open access without author charges, where catalogued.",
      },
      { value: "CLOSED", label: "Closed", description: "Journal is not catalogued as open access." },
    ],
  },
  {
    key: "doaj",
    label: "DOAJ",
    column: "openAlexDoajListed",
    valueType: "boolean",
    options: [
      {
        value: "true",
        label: "DOAJ listed",
        description: "Included in the Directory of Open Access Journals.",
      },
    ],
  },
  {
    key: "waiver",
    label: "Fee waiver",
    column: "doajHasWaiverPolicy",
    valueType: "boolean",
    options: [
      {
        value: "true",
        label: "Waiver available",
        description: "DOAJ reports an APC waiver or discount policy.",
      },
    ],
  },
] as const satisfies FilterSpec;

/** Watchlist is already locked to `scopusIndexStatus = 'STALE'`, so omit Scopus. */
export const JOURNAL_WATCHLIST_FILTER_SPEC: FilterSpec = JOURNAL_FILTER_SPEC.filter(
  (field) => field.key !== "scopus",
);

/** Shared indexed search predicate (reuses the repo-wide 3-char floor). */
export function buildJournalSearchWhere(
  query?: string | null,
): Record<string, unknown> {
  if (!isSearchableQuery(query)) return {};
  const term = query!.trim();
  return {
    OR: [
      { title: { contains: term, mode: "insensitive" as const } },
      { issn: { contains: term, mode: "insensitive" as const } },
      { printIssn: { contains: term, mode: "insensitive" as const } },
      { electronicIssn: { contains: term, mode: "insensitive" as const } },
    ],
  };
}

/** Resolves a validated sort option's `where` and `orderBy` clauses. */
export function resolveJournalSort(sort?: string | null): {
  where: Record<string, unknown>;
  orderBy: Record<string, unknown>[];
} {
  const option = JOURNAL_SORTS.find((entry) => entry.value === sort);
  const where =
    option && "where" in option && typeof option.where === "function"
      ? option.where()
      : {};
  const orderBy = option?.orderBy
    ? Array.isArray(option.orderBy)
      ? [...option.orderBy]
      : [option.orderBy]
    : [{ updatedAt: "desc" }];
  return { where, orderBy };
}

/** Single shared `where` builder for Journal Finder's shortlist and watchlist views. */
export function buildJournalQueryWhere({
  query,
  filters,
  spec = JOURNAL_FILTER_SPEC,
  sort,
  extraWhere,
}: {
  query?: string | null;
  filters?: FilterValues;
  spec?: FilterSpec;
  sort?: string | null;
  extraWhere?: Record<string, unknown>;
}): Record<string, unknown> {
  return andWhereClauses(
    { isDeleted: false },
    extraWhere ?? {},
    buildJournalSearchWhere(query),
    buildFilterWhere(spec, filters),
    resolveJournalSort(sort).where,
  );
}
