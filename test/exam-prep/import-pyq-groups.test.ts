/**
 * Group upsert matching for the PYQ importer.
 *
 * The property that matters: a repeated group title must never make two
 * different groups collapse into one row. Title matching is only safe when
 * the title is unique in the payload; otherwise the stimulus prefix decides.
 */
import { describe, expect, it } from "vitest";
import {
  findExistingGroup,
  getCorrectedQuestionExplanation,
  getCorrectedQuestionStem,
} from "../../scripts/exam-prep/import-pyq.mjs";

type ExistingGroup = { id: string; title: string | null; stimulusText: string };

const existing: ExistingGroup[] = [
  { id: "g1", title: "Passage", stimulusText: "First passage about epistemology and knowledge" },
  { id: "g2", title: "Passage", stimulusText: "Second passage about pedagogy and curriculum" },
];

describe("findExistingGroup", () => {
  it("matches by stimulus prefix when a title repeats", () => {
    const group = { title: "Passage", stimulusText: "Second passage about pedagogy and curriculum" };
    const titleCounts = new Map([["Passage", 2]]);

    const match = findExistingGroup(existing, group, group.stimulusText, titleCounts);

    expect(match?.id).toBe("g2");
  });

  it("falls back to a unique title when the stimulus text changed", () => {
    const group = { title: "Diagram", stimulusText: "A rewritten stimulus" };
    const rows = [...existing, { id: "g3", title: "Diagram", stimulusText: "Old wording" }];
    const titleCounts = new Map([
      ["Passage", 2],
      ["Diagram", 1],
    ]);

    const match = findExistingGroup(rows, group, group.stimulusText, titleCounts);

    expect(match?.id).toBe("g3");
  });

  it("does not match a repeated title against the wrong group", () => {
    const group = { title: "Passage", stimulusText: "A brand new passage" };
    const titleCounts = new Map([["Passage", 2]]);

    expect(findExistingGroup(existing, group, group.stimulusText, titleCounts)).toBeUndefined();
  });
});

describe("curated GATE question corrections", () => {
  it("replaces the corrupted GATE DA 2026 Q65 OCR stem with the reviewed math", () => {
    const stem = getCorrectedQuestionStem({ slug: "gate-da-2026-q65", stem: "1 T T n broken OCR" });
    expect(stem).toContain("\\frac{1}{n}");
    expect(stem).toContain("\\max_{x \\in S}");
    expect(stem).not.toContain("1 T T n");
    expect(stem).toContain("I_n - \\frac{1}{n}");
  });

  it("repairs the same detached matrix formula and answer-type wording in Q52", () => {
    const question = { slug: "gate-da-2026-q52", stem: "1 T T n broken formula", explanation: "Single choice question." };
    const stem = getCorrectedQuestionStem(question);
    const explanation = getCorrectedQuestionExplanation(question);
    expect(stem).toContain("I_n - \\frac{1}{n}");
    expect(stem).not.toContain("1 T T n");
    expect(explanation).toContain("Multiple-answer question");
    expect(explanation).toContain("A, D");
  });
});
