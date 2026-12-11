import { describe, expect, it } from "vitest";
import {
  compileAllDatabaseQueries,
  compileBooleanQuery,
  extractHighlightKeywords,
} from "@/lib/synth/boolean";
import type { ConceptBlock } from "@/lib/synth/types";

const SAMPLE_BLOCKS: ConceptBlock[] = [
  { id: "1", role: "Population", terms: ["emerging markets", "SMEs"] },
  { id: "2", role: "Intervention", terms: ["ESG disclosure", "green finance"] },
];

describe("compileBooleanQuery", () => {
  it("compiles OpenAlex queries with multi-word quoting", () => {
    expect(compileBooleanQuery(SAMPLE_BLOCKS, "OPENALEX")).toBe(
      '("emerging markets" OR SMEs) AND ("ESG disclosure" OR "green finance")',
    );
  });

  it("compiles native Scopus, WoS, PubMed, and IEEE syntax", () => {
    const all = compileAllDatabaseQueries(SAMPLE_BLOCKS);
    expect(all.SCOPUS).toBe(
      'TITLE-ABS-KEY("emerging markets" OR SMEs) AND TITLE-ABS-KEY("ESG disclosure" OR "green finance")',
    );
    expect(all.WOS).toBe(
      'TS=("emerging markets" OR SMEs) AND TS=("ESG disclosure" OR "green finance")',
    );
    expect(all.PUBMED).toContain('"emerging markets"[Title/Abstract]');
    expect(all.IEEE).toContain('"All Metadata":"ESG disclosure"');
  });

  it("returns empty string when all blocks have no terms", () => {
    expect(
      compileBooleanQuery([{ id: "1", role: "P", terms: ["  ", ""] }], "OPENALEX"),
    ).toBe("");
  });
});

describe("extractHighlightKeywords", () => {
  it("extracts deduplicated highlight terms from blocks or raw query", () => {
    expect(extractHighlightKeywords(SAMPLE_BLOCKS)).toEqual([
      "emerging markets",
      "SMEs",
      "ESG disclosure",
      "green finance",
    ]);
    expect(extractHighlightKeywords([], '("fintech" AND lending)')).toEqual([
      "fintech",
      "lending",
    ]);
  });
});
