import type { MetadataRoute } from "next";
import { unstable_cache } from "next/cache";

import prisma from "@/lib/db";
import { getJournalSitemapShardCount } from "@/lib/journal-sitemap";
import {
  SITEMAP_MAX_URLS,
  contentEntries,
} from "@/lib/sitemap";

export const dynamic = "force-dynamic";

/**
 * Journals outnumber every other module (about 180k), so they cannot share the
 * root sitemap's 50k budget. This route emits `/journal-finder/sitemap/[id].xml`
 * shards; `src/app/sitemap-index.xml/route.ts` lists them for crawlers.
 *
 * Each shard is cached for a day and only reads its own slice, so a crawler
 * never loads the whole journal table into memory.
 */
const getJournalShard = unstable_cache(
  async (shard: number) =>
    prisma.journal.findMany({
      where: { isDeleted: false },
      select: { id: true, createdAt: true, editedAt: true },
      orderBy: { id: "asc" },
      skip: shard * SITEMAP_MAX_URLS,
      take: SITEMAP_MAX_URLS,
    }),
  ["journal-sitemap-shard"],
  { revalidate: 86400 },
);

export async function generateSitemaps() {
  const shardCount = await getJournalSitemapShardCount();

  return Array.from({ length: shardCount }, (_, id) => ({ id }));
}

export default async function sitemap({
  id,
}: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  const shard = Number(await id);
  if (!Number.isInteger(shard) || shard < 0) return [];

  const journals = await getJournalShard(shard);
  return contentEntries(journals, (journal) => `/journal-finder/${journal.id}`);
}
