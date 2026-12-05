import type { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";
import { SEO_PAGES, LIST_PAGE_TEXT } from "@/constants/seo";

export const metadata: Metadata = buildMetadata({
  title: SEO_PAGES.journals.title,
  description: SEO_PAGES.journals.description,
  path: SEO_PAGES.journals.path,
  section: SEO_PAGES.journals.section,
});
import { createClient } from "@/utils/supabase/server";

import ListPageShell from "@/components/layout/ListPageShell";
import { JournalsList } from "@/components/journals/JournalsList";
import { getTrendingJournals } from "@/lib/trending";
import { TrendingList } from "@/components/feed/TrendingList";
import { getJournals } from "@/app/actions/journals";
import { AsyncListRegion } from "@/components/cards/AsyncListRegion";
import { JournalFinder } from "@/components/journals/JournalFinder";

type TrendingItem = import("@/types/trending").TrendingItem;

export default async function JournalsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tab?: string }>;
}) {
  const { q, tab } = await searchParams;
  const supabasePromise = createClient();

  return (
    <ListPageShell
      title={LIST_PAGE_TEXT.journals.title}
      description={LIST_PAGE_TEXT.journals.description}
      headerContent={
        <section
          aria-labelledby="journal-finder-form-heading"
          className="mb-8 rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-100 via-indigo-50 to-violet-100 p-4 shadow-sm dark:border-slate-700 dark:from-blue-950/50 dark:via-slate-900 dark:to-violet-950/50 sm:p-6"
        >
          <div className="mb-4">
            <h2
              id="journal-finder-form-heading"
              className="text-xl font-semibold text-slate-950 dark:text-slate-50"
            >
              Match your abstract to journal scopes
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Get a shortlist based on available aims, scope, and subject-area
              information.
            </p>
          </div>
          <JournalFinder />
        </section>
      }
      addHref="/journal-finder/add"
      addLabel="+ Suggest a Journal"
      tab={tab}
      enableTrending={true}
      allHref="/journal-finder"
      trendingHref="/journal-finder?tab=trending"
      trending={
        <AsyncListRegion
          fetcher={async () => {
            const supabase = await supabasePromise;
            const {
              data: { user },
            } = await supabase.auth.getUser();
            const items =
              (await getTrendingJournals()) as unknown as TrendingItem[];
            return { items, userId: user?.id };
          }}
        >
          {({ items, userId }) => (
            <section aria-labelledby="trending-journals-heading">
              <h2
                id="trending-journals-heading"
                className="mb-4 text-xl font-semibold text-slate-950 dark:text-slate-50"
              >
                Trending journals
              </h2>
              <TrendingList items={items} currentUserId={userId ?? ""} />
            </section>
          )}
        </AsyncListRegion>
      }
      all={
        <AsyncListRegion
          key={q}
          fetcher={async () => {
            const supabase = await supabasePromise;
            const {
              data: { user },
            } = await supabase.auth.getUser();
            const journals = await getJournals(q ?? "", 10);
            return { journals, userId: user?.id };
          }}
        >
          {({ journals, userId }) => (
            <section aria-labelledby="journal-directory-heading">
              <h2
                id="journal-directory-heading"
                className="mb-4 text-xl font-semibold text-slate-950 dark:text-slate-50"
              >
                Browse the journal catalogue
              </h2>
              <JournalsList
                journals={journals}
                currentUserId={userId}
                initialQuery={q ?? ""}
              />
            </section>
          )}
        </AsyncListRegion>
      }
    />
  );
}
