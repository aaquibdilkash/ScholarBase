import type { Metadata } from "next";

import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getWatchlistJournals } from "@/app/actions/journals";
import {
  JOURNAL_WATCHLIST_FILTER_SPEC,
  buildJournalQueryWhere,
} from "@/lib/list-filters/journal";
import { parseFilterParams } from "@/lib/list-filters/parse";
import { buildMetadata } from "@/lib/seo";
import CreateOrEditPageShell from "@/components/layout/CreateOrEditPageShell";
import { WatchlistList } from "@/components/journals/WatchlistList";

export const metadata: Metadata = buildMetadata({
  title: "Scopus Discontinued & Watchlist Journals",
  description:
    "Browse journals formerly indexed or discontinued in Scopus so you can verify indexing status before submitting your manuscript.",
  path: "/journal-finder/watchlist",
  section: "Journal Finder",
});

export default async function ScopusWatchlistPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const initialSort = typeof params.sort === "string" ? params.sort : undefined;
  const initialFilters = parseFilterParams(JOURNAL_WATCHLIST_FILTER_SPEC, params);
  const where = buildJournalQueryWhere({
    query: q,
    filters: initialFilters,
    spec: JOURNAL_WATCHLIST_FILTER_SPEC,
    sort: initialSort,
    extraWhere: { scopusIndexStatus: "STALE" },
  });

  const [user, totalCount, firstPage] = await Promise.all([
    getCurrentUser(),
    prisma.journal.count({ where: where as never }),
    getWatchlistJournals(q, 10, undefined, initialFilters, initialSort),
  ]);

  return (
    <CreateOrEditPageShell
      title="Scopus Discontinued Watchlist"
      description="Journals marked as formerly covered or discontinued in our latest Scopus source list. Always verify current status directly with Scopus before submitting."
      backHref="/journal-finder"
      backLabel="Back to Journal Finder"
    >
      <WatchlistList
        initialItems={firstPage.items}
        totalCount={totalCount}
        currentUserId={user?.id}
        initialQuery={q}
        initialFilters={initialFilters}
        initialSort={initialSort}
      />
    </CreateOrEditPageShell>
  );
}
