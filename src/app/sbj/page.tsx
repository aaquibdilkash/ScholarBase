import type { Metadata } from "next";

import { VenueDirectory } from "@/components/publishing/VenueDirectory";
import { buildMetadata } from "@/lib/seo";
import { getPublishedVenues } from "@/lib/publishing/public";

export const metadata: Metadata = buildMetadata({
  title: "Research journals",
  description:
    "Open-access research journals published by ScholarBase, with their editorial boards, aims and scope, and full archives.",
  path: "/sbj",
  section: "Research journals",
});

export default async function JournalsIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string | string[]; q?: string | string[] }>;
}) {
  const query = await searchParams;
  const search = typeof query.q === "string" ? query.q : undefined;
  const page = await getPublishedVenues(
    "JOURNAL",
    typeof query.cursor === "string" ? query.cursor : undefined,
    search,
  );
  return <VenueDirectory type="JOURNAL" venues={page.items} nextCursor={page.nextCursor} query={search} />;
}
