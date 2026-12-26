import type { Metadata } from "next";

import { buildMetadata } from "@/lib/seo";
import CreateOrEditPageShell from "@/components/layout/CreateOrEditPageShell";
import { RankMapperClient } from "@/components/journals/RankMapperClient";

export const metadata: Metadata = buildMetadata({
  title: "Journal Rank Mapper",
  description:
    "Batch-tag up to 100 ISSNs, journal titles, BibTeX, or RIS exports with Scopus, Web of Science, JCR, SJR, ABDC, and open access metadata and export CSV.",
  path: "/journal-finder/mapper",
  section: "Journal Finder",
});

export default function JournalRankMapperPage() {
  return (
    <CreateOrEditPageShell
      title="Journal Rank Mapper"
      description="Paste ISSNs or journal titles (or upload a BibTeX/RIS export) to batch-check Scopus, WoS, JCR, SJR, ABDC, and open access status."
      backHref="/journal-finder"
      backLabel="Back to Journal Finder"
    >
      <RankMapperClient />
    </CreateOrEditPageShell>
  );
}
