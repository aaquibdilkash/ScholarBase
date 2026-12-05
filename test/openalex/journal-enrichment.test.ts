import { describe, expect, it } from "vitest";

import { journalSourceFieldPatch } from "@/lib/openalex/journal-enrichment";
import {
  findJournalSourceData,
  getJournalSourceIndex,
  type JournalSourceIndex,
} from "@/lib/openalex/journal-source-data";

describe("journal source enrichment", () => {
  it("loads the bundled source datasets into an ISSN index", async () => {
    const index = await getJournalSourceIndex();
    expect(index.size).toBeGreaterThan(20_000);
    expect([...index.values()].some((record) => record.scopusStatus)).toBe(true);
    expect(index.get("28129709")?.sjrScore).toBe(0.437);
  }, 120_000);

  it("matches external records by normalized ISSN and prefers active Scopus status", () => {
    const index: JournalSourceIndex = new Map([
      [
        "20493630",
        {
          doajListed: true,
          scopusStatus: "STALE",
          scopusDataVersion: "Oct 2026",
        },
      ],
      [
        "12345679",
        {
          scopusStatus: "VERIFIED",
          scopusDataVersion: "Oct 2026",
        },
      ],
    ]);

    expect(
      findJournalSourceData(index, ["2049-3630", "1234-5679"]),
    ).toMatchObject({
      doajListed: true,
      scopusStatus: "VERIFIED",
    });
  });

  it("maps source metrics while preserving already curated journal values", () => {
    const sourceData = {
      doajListed: true as const,
      doajSubjects: "Health Sciences",
      aimsScopeUrl: "https://journal.example/aims",
      scopusStatus: "VERIFIED" as const,
      scopusSourceUrl: "https://www.scopus.com/sourceid/123",
      scopusDataVersion: "Oct 2026",
      abdcRanking: "A_STAR" as const,
      abdcYear: 2025,
      sjrScore: 2.4,
      sjrQuartile: "Q1" as const,
      sjrYear: 2025,
      sjrSourceUrl: "https://www.scimagojr.com/journalsearch.php?q=123&tip=sid",
    };

    expect(journalSourceFieldPatch(sourceData)).toMatchObject({
      openAlexDoajListed: true,
      subjectArea: "Health Sciences",
      aboutSourceUrl: "https://journal.example/aims",
      scopusIndexStatus: "VERIFIED",
      scopusDataVersion: "Oct 2026",
      abdcRanking: "A_STAR",
      abdcYear: 2025,
      sjrScore: 2.4,
      sjrQuartile: "Q1",
      sjrYear: 2025,
    });

    expect(
      journalSourceFieldPatch(sourceData, {
        openAlexDoajListed: true,
        aboutSourceUrl: "https://curated.example/scope",
        subjectArea: "Curated area",
        scopusIndexStatus: "VERIFIED",
        abdcIndexStatus: "VERIFIED",
        sjrScore: 8.1,
        sjrQuartile: "Q2",
        sjrSourceUrl: null,
      }),
    ).not.toMatchObject({
      aboutSourceUrl: "https://journal.example/aims",
      subjectArea: "Health Sciences",
      scopusIndexStatus: "VERIFIED",
      abdcRanking: "A_STAR",
      sjrScore: 2.4,
      sjrQuartile: "Q1",
    });

    expect(
      journalSourceFieldPatch(sourceData, {
        openAlexDoajListed: true,
        aboutSourceUrl: null,
        subjectArea: "Health Sciences",
        scopusIndexStatus: "VERIFIED",
        abdcIndexStatus: "VERIFIED",
        sjrScore: 1301,
        sjrQuartile: "Q1",
        sjrSourceUrl:
          "https://www.scimagojr.com/journalsearch.php?q=20250&tip=sid",
      }),
    ).toMatchObject({
      sjrScore: 2.4,
      sjrYear: 2025,
    });
  });
});
