import { NextResponse } from "next/server";

import { getPublishedArticles, getVenuePage } from "@/lib/publishing/public";
import { buildVenueRssXml } from "@/lib/publishing/rss";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const result = await getVenuePage(slug, "CONFERENCE");
  if (!result || !result.indexable) {
    return new NextResponse("Not found", { status: 404 });
  }

  const articles = await getPublishedArticles(result.venue.id, 50);
  const xml = buildVenueRssXml(result.venue, articles);

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
