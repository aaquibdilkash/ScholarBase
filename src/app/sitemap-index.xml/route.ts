import { NextResponse } from "next/server";

import { SITE_URL } from "@/constants/seo";
import { getJournalSitemapShardCount } from "@/lib/journal-sitemap";
import { journalSitemapUrls, sitemapIndexXml } from "@/lib/sitemap";

export const dynamic = "force-dynamic";

/**
 * One index for every sitemap file: the root `/sitemap.xml` plus the journal
 * shards. Next does not emit an index automatically for `generateSitemaps`, so
 * `robots.ts` points crawlers here instead of at a single shard.
 */
export async function GET() {
  const shardCount = await getJournalSitemapShardCount();
  const xml = sitemapIndexXml([
    `${SITE_URL}/sitemap.xml`,
    ...journalSitemapUrls(shardCount),
  ]);

  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/xml",
      "Cache-Control": "public, max-age=0, s-maxage=86400",
    },
  });
}
