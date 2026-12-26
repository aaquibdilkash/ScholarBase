import { beforeEach, describe, expect, it, vi } from "vitest";

const { findMany, allowSearchRequest } = vi.hoisted(() => ({
  findMany: vi.fn(),
  allowSearchRequest: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ default: { journal: { findMany } } }));
vi.mock("@/lib/auth", () => ({
  getCurrentUser: vi.fn(async () => ({ id: "viewer" })),
}));
vi.mock("@/lib/search-rate-limit", () => ({ allowSearchRequest }));

import { batchMapJournals } from "@/app/actions/journalMapper";
import { MAX_MAPPER_ENTRIES } from "@/lib/journal-export";

beforeEach(() => {
  findMany.mockReset();
  allowSearchRequest.mockReset();
  allowSearchRequest.mockResolvedValue(true);
});

describe("batchMapJournals", () => {
  it("rejects non-array input", async () => {
    const result = await batchMapJournals("1234-5678" as unknown as string[]);
    expect(result).toEqual({
      success: false,
      error: "Please provide a list of ISSNs or titles.",
    });
    expect(findMany).not.toHaveBeenCalled();
  });

  it("enforces rate limiting", async () => {
    allowSearchRequest.mockResolvedValue(false);
    const result = await batchMapJournals(["Nature"]);
    expect(result).toEqual({
      success: false,
      error: "Too many requests. Please try again in a moment.",
    });
    expect(findMany).not.toHaveBeenCalled();
  });

  it("returns empty rows for blank input without querying the database", async () => {
    const result = await batchMapJournals(["", "   "]);
    expect(result).toEqual({ success: true, rows: [] });
    expect(findMany).not.toHaveBeenCalled();
  });

  it("matches journals by ISSN and case-insensitive title while marking misses", async () => {
    findMany.mockResolvedValue([
      {
        id: "j1",
        title: "Nature",
        publisher: "Springer Nature",
        issn: "0028-0836",
        printIssn: null,
        electronicIssn: "1476-4687",
        scopusIndexStatus: "VERIFIED",
        scopusDataVersion: "2026-01",
        wosIndex: "SCIE",
        jcrImpactFactor: 50.5,
        jcrQuartile: "Q1",
        jcrYear: 2025,
        sjrScore: 18.5,
        sjrQuartile: "Q1",
        sjrYear: 2025,
        abdcRanking: "NONE",
        abdcYear: null,
        openAccess: "HYBRID",
        openAlexDoajListed: false,
        doajHasApc: null,
        doajApcAmount: null,
        doajHasWaiverPolicy: null,
      },
    ]);

    const result = await batchMapJournals([
      "14764687",
      "nature",
      "Unknown Journal",
    ]);

    expect(findMany).toHaveBeenCalledTimes(1);
    expect(result.success).toBe(true);
    expect(result.rows).toHaveLength(3);
    expect(result.rows?.[0]).toMatchObject({
      input: "14764687",
      matched: true,
      id: "j1",
      title: "Nature",
      issn: "0028-0836",
    });
    expect(result.rows?.[1]).toMatchObject({
      input: "nature",
      matched: true,
      id: "j1",
    });
    expect(result.rows?.[2]).toEqual({
      input: "Unknown Journal",
      matched: false,
    });
  });

  it("caps lookups at MAX_MAPPER_ENTRIES", async () => {
    findMany.mockResolvedValue([]);
    const entries = Array.from(
      { length: MAX_MAPPER_ENTRIES + 20 },
      (_, i) => `Journal Title ${i}`,
    );

    const result = await batchMapJournals(entries);
    expect(result.success).toBe(true);
    expect(result.rows).toHaveLength(MAX_MAPPER_ENTRIES);
  });
});
