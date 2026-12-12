import { describe, expect, it } from "vitest";

import { buildVenueRssXml } from "@/lib/publishing/rss";
import type { ArticleSummary, PublicVenue } from "@/lib/publishing/public";

describe("buildVenueRssXml", () => {
  it("builds valid RSS 2.0 XML with article links and authors", () => {
    const venue = {
      id: "v-1",
      slug: "applied-computing",
      name: "Applied Computing & Research",
      type: "JOURNAL",
      coverImageUrl: null,
      publisherName: "ScholarBase",
      publisherLocation: null,
      country: "India",
      language: "English",
      subjectArea: null,
      medium: "Online",
      startYear: 2026,
      issn: null,
      eissn: null,
      frequency: "Quarterly",
      contactEmail: null,
      launchedAt: null,
      isPublished: true,
      isDemo: false,
      aimsAndScope: null,
      authorGuidelines: null,
      peerReviewPolicy: null,
      ethicsPolicy: null,
      editorName: null,
      editorAffiliation: null,
      editorOrcid: null,
      reviewModel: "DOUBLE_BLIND",
      licenseUrl: null,
      createdAt: new Date("2026-01-01T00:00:00Z"),
      board: [],
    } satisfies PublicVenue;

    const articles: ArticleSummary[] = [
      {
        id: "art-1",
        title: "Zero-Compute Reads <v2>",
        abstract: "Fast reads & indexing.",
        keywords: null,
        jelCodes: null,
        fundingStatement: null,
        dataAvailabilityStatement: null,
        ethicsStatement: null,
        competingInterests: null,
        aiUseStatement: null,
        doi: null,
        isbn: null,
        volume: 1,
        issue: 1,
        firstPage: "1",
        lastPage: "8",
        pageRange: "1–8",
        submittedAt: new Date("2026-12-01T00:00:00Z"),
        publishedAt: new Date("2026-12-10T00:00:00Z"),
        authors: [{ name: "A. Researcher" }],
        fileName: "paper.pdf",
        sizeBytes: 1000,
        publicationNotices: [],
      },
    ];

    const rss = buildVenueRssXml(venue, articles);
    expect(rss).toContain('<rss version="2.0"');
    expect(rss).toContain("<title>Zero-Compute Reads &lt;v2&gt;</title>");
    expect(rss).toContain("<dc:creator>A. Researcher</dc:creator>");
    expect(rss).toContain("/sbj/applied-computing/article/art-1");
  });
});
