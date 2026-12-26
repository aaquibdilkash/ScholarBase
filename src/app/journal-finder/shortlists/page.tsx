import type { Metadata } from "next";
import Link from "next/link";

import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getShortlistJournals } from "@/app/actions/journals";
import {
  JOURNAL_FILTER_SPEC,
  buildJournalQueryWhere,
} from "@/lib/list-filters/journal";
import { parseFilterParams } from "@/lib/list-filters/parse";
import { buildMetadata } from "@/lib/seo";
import CreateOrEditPageShell from "@/components/layout/CreateOrEditPageShell";
import { ShortlistManager } from "@/components/journals/ShortlistManager";

export const metadata: Metadata = buildMetadata({
  title: "Journal Shortlists",
  description:
    "Organize your bookmarked journals, compare up to five side by side, and export your shortlist to CSV.",
  path: "/journal-finder/shortlists",
  section: "Journal Finder",
});

export default async function JournalShortlistsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <CreateOrEditPageShell
        title="Journal Shortlists"
        description="Bookmark journals across Journal Finder to build your shortlist and compare them side by side."
        backHref="/journal-finder"
        backLabel="Back to Journal Finder"
      >
        <div className="sb-card space-y-3 p-6 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Sign in to view your bookmarked journals and compare them side by side.
          </p>
          <Link
            prefetch={false}
            href="/login?callbackUrl=%2Fjournal-finder%2Fshortlists"
            className="sb-button-primary inline-flex px-5 py-2.5 text-sm"
          >
            Sign in
          </Link>
        </div>
      </CreateOrEditPageShell>
    );
  }

  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const initialSort = typeof params.sort === "string" ? params.sort : undefined;
  const initialFilters = parseFilterParams(JOURNAL_FILTER_SPEC, params);
  const journalWhere = buildJournalQueryWhere({
    query: q,
    filters: initialFilters,
    spec: JOURNAL_FILTER_SPEC,
    sort: initialSort,
  });

  const [totalCount, firstPage] = await Promise.all([
    prisma.journalBookmark.count({
      where: {
        userId: user.id,
        journal: journalWhere as never,
      },
    }),
    getShortlistJournals(10, undefined, q, initialFilters, initialSort),
  ]);

  return (
    <CreateOrEditPageShell
      title="Journal Shortlists"
      description="Your bookmarked journals ready to compare side by side or export as CSV."
      backHref="/journal-finder"
      backLabel="Back to Journal Finder"
    >
      <ShortlistManager
        initialItems={firstPage.items}
        totalCount={totalCount}
        currentUserId={user.id}
        initialQuery={q}
        initialFilters={initialFilters}
        initialSort={initialSort}
      />
    </CreateOrEditPageShell>
  );
}
