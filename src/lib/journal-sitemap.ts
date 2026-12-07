import { unstable_cache } from "next/cache";

import prisma from "@/lib/db";
import { sitemapShardCount } from "@/lib/sitemap";

/**
 * Shard count for the journal sitemap, cached for a day.
 *
 * The journal table is the only module large enough to need its own sitemap
 * shards, so the count lives here instead of being duplicated by both the
 * sitemap route and the sitemap-index route.
 */
export const getJournalSitemapShardCount = unstable_cache(
  async () =>
    sitemapShardCount(
      await prisma.journal.count({ where: { isDeleted: false } }),
    ),
  ["journal-sitemap-shard-count"],
  { revalidate: 86400 },
);
