import type { Metadata } from "next";

import { VenueDirectory } from "@/components/publishing/VenueDirectory";
import { buildMetadata } from "@/lib/seo";
import { getPublishedVenues } from "@/lib/publishing/public";

export const metadata: Metadata = buildMetadata({
  title: "Conferences",
  description:
    "Conference proceedings published by ScholarBase, with their committees, volumes, and ISBN record.",
  path: "/sbc",
  section: "Conferences",
});

export default async function ConferencesIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string | string[]; q?: string | string[] }>;
}) {
  const query = await searchParams;
  const search = typeof query.q === "string" ? query.q : undefined;
  const page = await getPublishedVenues(
    "CONFERENCE",
    typeof query.cursor === "string" ? query.cursor : undefined,
    search,
  );
  return <VenueDirectory type="CONFERENCE" venues={page.items} nextCursor={page.nextCursor} query={search} />;
}
