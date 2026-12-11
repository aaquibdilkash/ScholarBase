import { describe, expect, it } from "vitest";
import {
  buildPrismaMethodsParagraph,
  calculateCohensKappa,
  computePrisma2020Counts,
} from "@/lib/synth/prisma";

describe("calculateCohensKappa", () => {
  it("returns 1.0 for perfect dual-reviewer agreement", () => {
    const res = calculateCohensKappa([
      { reviewPaperId: "p1", userId: "u1", decision: "INCLUDED" },
      { reviewPaperId: "p1", userId: "u2", decision: "INCLUDED" },
      { reviewPaperId: "p2", userId: "u1", decision: "EXCLUDED" },
      { reviewPaperId: "p2", userId: "u2", decision: "EXCLUDED" },
    ]);
    expect(res.kappa).toBe(1);
    expect(res.agreementPercent).toBe(100);
    expect(res.pairCount).toBe(2);
  });

  it("returns null when fewer than 2 reviewers screened any paper", () => {
    const res = calculateCohensKappa([
      { reviewPaperId: "p1", userId: "u1", decision: "INCLUDED" },
    ]);
    expect(res.kappa).toBeNull();
    expect(res.pairCount).toBe(0);
  });
});

describe("computePrisma2020Counts", () => {
  it("computes accurate PRISMA 2020 box counts and exclusion reasons", () => {
    const counts = computePrisma2020Counts({
      recordsIdentified: 120,
      duplicatesRemoved: 20,
      papers: [
        {
          id: "1",
          stage: "TITLE_ABSTRACT",
          finalStatus: "EXCLUDED",
          exclusionReason: "Wrong population",
          fullTextSource: "NONE",
        },
        {
          id: "2",
          stage: "FULL_TEXT",
          finalStatus: "EXCLUDED",
          exclusionReason: "Full text unavailable",
          fullTextSource: "NONE",
        },
        {
          id: "3",
          stage: "FULL_TEXT",
          finalStatus: "EXCLUDED",
          exclusionReason: "No empirical data",
          fullTextSource: "OA_URL",
        },
        {
          id: "4",
          stage: "INCLUDED",
          finalStatus: "INCLUDED",
          exclusionReason: null,
          fullTextSource: "LOCAL_BROWSER_PDF",
        },
      ],
      decisions: [],
    });

    expect(counts.recordsIdentified).toBe(120);
    expect(counts.duplicatesRemoved).toBe(20);
    expect(counts.recordsScreened).toBe(4);
    expect(counts.excludedTitleAbstract).toBe(1);
    expect(counts.reportsSought).toBe(3);
    expect(counts.reportsNotRetrieved).toBe(1);
    expect(counts.reportsAssessed).toBe(2);
    expect(counts.excludedFullText).toBe(1);
    expect(counts.studiesIncluded).toBe(1);

    const methods = buildPrismaMethodsParagraph({
      projectTitle: "ESG Review",
      counts,
      searchLogs: [
        {
          sourceDatabase: "OPENALEX",
          queryString: "ESG",
          executedAt: "2026-12-11T00:00:00.000Z",
          totalHits: 120,
        },
      ],
    });
    expect(methods).toContain("PRISMA 2020 guidelines");
    expect(methods).toContain("n = 1 studies included");
  });
});
