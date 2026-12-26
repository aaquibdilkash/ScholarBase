import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  embedTexts: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  default: {
    $queryRaw: (...args: unknown[]) => mocks.queryRaw(...args),
  },
}));

vi.mock("@/lib/semantic/model", () => ({
  embedTexts: (...args: unknown[]) => mocks.embedTexts(...args),
}));

import {
  JournalFinderEmbeddingError,
  buildMatchRationale,
  findJournalsForAbstract,
} from "@/lib/semantic/journal-finder";
import {
  averageEmbeddingVectors,
  splitJournalTextIntoChunks,
  splitTextIntoChunks,
} from "@/lib/semantic/chunks";

function sqlText(call: unknown): string {
  if (Array.isArray(call)) return call.join("?");
  const query = call as { sql?: string; text?: string; strings?: string[] };
  return query.sql ?? query.text ?? query.strings?.join("?") ?? "";
}

/**
 * The mocked `$queryRaw` is a tag function, so a call is the template strings
 * array plus its interpolated values. Nested `Prisma.sql` fragments live among
 * those values, and their column text is only in the fragment itself.
 */
function nestedSqlText(call: unknown): string {
  if (Array.isArray(call)) return call.map(nestedSqlText).join(" ");
  if (call && typeof call === "object" && "sql" in call) {
    const fragment = call as { sql: string; values?: unknown[] };
    return [fragment.sql, ...(fragment.values ?? []).map(nestedSqlText)].join(
      " ",
    );
  }
  return typeof call === "string" ? call : "";
}

describe("journal finder matching", () => {
  beforeEach(() => {
    mocks.queryRaw.mockReset();
    mocks.embedTexts.mockReset();
  });

  it("splits long abstracts into bounded chunks without dropping text", () => {
    const abstract = `${"alpha beta gamma. ".repeat(80)}${"delta ".repeat(90)}`;
    const chunks = splitTextIntoChunks(abstract, 120);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 120)).toBe(true);
    expect(chunks.join(" ").replace(/\s+/gu, " ")).toBe(
      abstract.trim().replace(/\s+/gu, " "),
    );
  });

  it("preserves journal titles and metadata across all chunks", () => {
    const journalText = [
      "Journal: Journal of Graphs",
      `Scope: ${"graph structures and network algorithms. ".repeat(20)}`,
      "JCR disciplines: MATHEMATICS",
      "SCImago subject areas: Mathematics",
    ].join("\n");
    const chunks = splitJournalTextIntoChunks(journalText, 180);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 180)).toBe(true);
    expect(chunks.every((chunk) => chunk.startsWith("Journal: Journal of Graphs"))).toBe(true);
    expect(chunks.join(" ")).toContain("JCR disciplines: MATHEMATICS");
    expect(chunks.join(" ")).toContain("SCImago subject areas: Mathematics");
  });

  it("averages chunk vectors and normalizes the combined vector", () => {
    const result = averageEmbeddingVectors([
      [1, 0],
      [0, 1],
    ]);

    expect(result[0]).toBeCloseTo(Math.SQRT1_2);
    expect(result[1]).toBeCloseTo(Math.SQRT1_2);
    expect(Math.hypot(...result)).toBeCloseTo(1);
  });

  it("queries only live journals with scope metadata and returns clamped similarity", async () => {
    const match = {
      id: "journal-1",
      title: "Journal of Graphs",
      publisher: "Graph Press",
      website: null,
      about: "Graph theory.",
      subjectArea: "Mathematics",
      openAlexDoajListed: true,
      doajSubjects: "Mathematics",
      doajKeywords: "graph theory",
      doajHasApc: false,
      doajApcAmount: null,
      scopusIndexStatus: "VERIFIED",
      scopusDataVersion: "Oct 2026",
      scopusSubjectAreas: ["Mathematics"],
      abdcRanking: "A",
      abdcYear: 2025,
      jcrImpactFactor: 4.2,
      jcrYear: 2026,
      jcrQuartile: "Q1",
      jcrDisciplines: ["MATHEMATICS"],
      wosCategories: ["Mathematics"],
      sjrScore: 1.2,
      sjrYear: 2025,
      sjrQuartile: "Q1",
      scimagoCategories: ["Discrete Mathematics"],
      scimagoAreas: ["Mathematics"],
      similarity: "0.82",
    };
    mocks.embedTexts.mockResolvedValue([Array.from({ length: 384 }, () => 1)]);
    mocks.queryRaw.mockResolvedValue([match]);

    const expected = {
      ...match,
      similarity: 0.82,
      matchReason: "Closest scope area: MATHEMATICS",
    };
    await expect(
      findJournalsForAbstract("A sufficiently long research abstract."),
    ).resolves.toEqual([expected]);

    const query = sqlText(mocks.queryRaw.mock.calls[0][0]);
    const fragments = nestedSqlText(mocks.queryRaw.mock.calls[0]);
    expect(mocks.embedTexts).toHaveBeenCalledWith([
      "A sufficiently long research abstract.",
    ]);
    expect(query).toContain('journal."isDeleted" = false');
    expect(query).toContain('journal."embedding" IS NOT NULL');
    expect(fragments).toContain('journal."jcrDisciplines"');
    expect(fragments).toContain('journal."wosCategories"');
    expect(fragments).toContain('journal."scopusSubjectAreas"');
    expect(fragments).toContain('journal."doajKeywords"');
    expect(query).toContain("ORDER BY journal.");
    expect(query).toContain("LIMIT ?");
  });

  it("uses an exact scan over the filtered set instead of post-filtered HNSW", async () => {
    mocks.embedTexts.mockResolvedValue([Array.from({ length: 384 }, () => 1)]);
    mocks.queryRaw.mockResolvedValue([]);

    await findJournalsForAbstract("A sufficiently long research abstract.", {
      scopus: ["VERIFIED"],
    });

    const query = sqlText(mocks.queryRaw.mock.calls[0][0]);
    // HNSW applies WHERE after choosing candidates, so a selective filter
    // starves the LIMIT. The materialized CTE forces an exact sort instead.
    expect(query).toContain("WITH matched AS MATERIALIZED");
    expect(nestedSqlText(mocks.queryRaw.mock.calls[0])).toContain(
      'journal."scopusIndexStatus"',
    );
    expect(query).toContain("ORDER BY matched.");
    expect(query).not.toContain("ORDER BY journal.");
  });

  it("reports embedding failures before querying the journal index", async () => {
    mocks.embedTexts.mockRejectedValue(new SyntaxError("Invalid model config"));

    await expect(
      findJournalsForAbstract("A sufficiently long research abstract."),
    ).rejects.toBeInstanceOf(JournalFinderEmbeddingError);
    expect(mocks.queryRaw).not.toHaveBeenCalled();
  });

  it("builds a concise rationale from overlapping scope terms", () => {
    const reason = buildMatchRationale(
      "Stochastic volatility option pricing in emerging equity markets.",
      {
        subjectArea: "Finance",
        doajSubjects: null,
        doajKeywords: "volatility, option pricing, derivatives",
        scopusSubjectAreas: ["Economics"],
        jcrDisciplines: [],
        wosCategories: [],
        scimagoCategories: [],
        scimagoAreas: [],
        about: null,
      },
    );
    expect(reason).toContain("volatility");
    expect(reason).toContain("option");
    expect(reason).toContain("pricing");
  });
});
