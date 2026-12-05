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
import { JournalFinderResultsProvider } from "@/components/journals/JournalFinderResultsContext";
import { JournalFinderTabs } from "@/components/journals/JournalFinderTabs";

type TrendingItem = import("@/types/trending").TrendingItem;

export default async function JournalsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tab?: string }>;
}) {
  const { q, tab } = await searchParams;
  const supabasePromise = createClient();

  return (
    <JournalFinderResultsProvider>
      <ListPageShell
        title={LIST_PAGE_TEXT.journals.title}
        description={LIST_PAGE_TEXT.journals.description}
        headerContent={<JournalFinder />}
        tabBar={<JournalFinderTabs tab={tab} />}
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
    </JournalFinderResultsProvider>
  );
}
