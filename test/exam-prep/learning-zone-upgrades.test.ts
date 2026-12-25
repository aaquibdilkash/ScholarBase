import { describe, expect, it } from "vitest";
import { formatPaperSessionLabel, formatPaperTitle } from "@/lib/format";
import {
  escapeCurrencyDollars,
  repairCorruptedLatex,
  stripMarkdownForSnippet,
} from "@/lib/exam-prep/exam-text.mjs";
import {
  evaluateCutoffStatus,
  getCutoffReference,
} from "@/lib/exam-prep/cutoffs";
import {
  computeNextSrsEntry,
  getDueSrsQuestionIds,
} from "@/lib/exam-prep/local-progress";

describe("formatPaperSessionLabel duplicate year guard", () => {
  it("does not append year when session already contains a year", () => {
    expect(
      formatPaperSessionLabel({
        title: "UGC-NET Commerce Dec 2025",
        session: "December 2025",
        year: 2026,
      }),
    ).toBe("December 2025");
  });

  it("appends year when session does not contain one", () => {
    expect(
      formatPaperSessionLabel({
        title: "UGC-NET Commerce",
        session: "November",
        year: 2021,
      }),
    ).toBe("November 2021");
  });
});

describe("NTA cutoff reference helpers", () => {
  it("returns subject-specific cutoff bands and evaluates status cleanly", () => {
    const commerce = getCutoffReference("ugc-net-commerce");
    expect(commerce.label).toContain("Commerce");

    const jrf = evaluateCutoffStatus(70, commerce.bands.UR);
    expect(jrf.status).toBe("jrf");
    expect(jrf.gapToJrf).toBe(0);

    const ap = evaluateCutoffStatus(61, commerce.bands.UR);
    expect(ap.status).toBe("assistant_professor");
    expect(ap.gapToJrf).toBe(7);

    const below = evaluateCutoffStatus(40, commerce.bands.UR);
    expect(below.status).toBe("below");
  });
});

describe("SM-2 local spaced repetition helpers", () => {
  const DAY = 24 * 60 * 60 * 1000;
  const now = 1_700_000_000_000;

  it("advances intervals 1d -> 3d -> 7d -> 21d on good and resets on again", () => {
    const r1 = computeNextSrsEntry(undefined, "good", now);
    expect(r1.step).toBe(0);
    expect(r1.dueAt - now).toBe(DAY);

    const r2 = computeNextSrsEntry(r1, "good", now);
    expect(r2.step).toBe(1);
    expect(r2.dueAt - now).toBe(3 * DAY);

    const r3 = computeNextSrsEntry(r2, "good", now);
    expect(r3.step).toBe(2);
    expect(r3.dueAt - now).toBe(7 * DAY);

    const r4 = computeNextSrsEntry(r3, "good", now);
    expect(r4.step).toBe(3);
    expect(r4.dueAt - now).toBe(21 * DAY);

    const reset = computeNextSrsEntry(r4, "again", now);
    expect(reset.step).toBe(0);
    expect(reset.dueAt - now).toBe(DAY);
  });

  it("returns only due deduplicated ids sorted oldest first", () => {
    const due = getDueSrsQuestionIds(
      ["q1", "q2", "q1", "q3"],
      {
        q1: { step: 0, dueAt: now - 1000, lastReviewedAt: now - DAY },
        q2: { step: 1, dueAt: now + DAY, lastReviewedAt: now },
      },
      now,
      15,
    );
    expect(due).toEqual(["q3", "q1"]);
  });
});

describe("Batch A LaTeX, currency, snippet, and title helpers", () => {
  it("repairs control-char and stripped LaTeX commands", () => {
    expect(repairCorruptedLatex("\frac{100}{240}\times100=41.67%")).toBe(
      "\\frac{100}{240}\\times100=41.67%",
    );
    expect(repairCorruptedLatex("rac{100}{240} imes 100 = 41.67%")).toBe(
      "\\frac{100}{240} \\times 100 = 41.67%",
    );
  });

  it("escapes currency dollar prose without breaking real math", () => {
    const prose = "Contribution is $80. Total contribution = $80,000 for 1000 units.";
    expect(escapeCurrencyDollars(prose)).toContain("\\$80. Total contribution = \\$");

    const range = "Unit margin = $100 – $20 = $80 per unit.";
    expect(escapeCurrencyDollars(range)).toContain("\\$100 – \\$20");

    const math = "Formula: $\\frac{100}{240} \\times 100 = 41.67\\%$ and $x^2 + 1 = 0$.";
    expect(escapeCurrencyDollars(math)).toBe(math);

    const block = "$$\\frac{a}{b} = c$$";
    expect(escapeCurrencyDollars(block)).toBe(block);
  });

  it("strips markdown table pipes and dividers from paper snippets", () => {
    const raw =
      "Match List-I with List-II:\n| LIST-I | LIST-II |\n|:--- |:--- |\n| A. One | I. First |";
    const snippet = stripMarkdownForSnippet(raw, 180);
    expect(snippet).not.toContain("|");
    expect(snippet).not.toContain(":---");
    expect(snippet).toContain("LIST-I");
    expect(snippet).toContain("A. One");
  });

  it("appends missing year and strips scraped PDF junk in formatPaperTitle", () => {
    expect(
      formatPaperTitle({ title: "UGC-NET Commerce 3 January Morning", year: 2026 }),
    ).toBe("UGC-NET Commerce 3 January Morning 2026");
    expect(formatPaperTitle({ title: "GATE DA 2026", year: 2026 })).toBe(
      "GATE DA 2026",
    );
    expect(
      formatPaperTitle({
        title: "UGC-NET Economics 2025 Question Paper PDF (Free Download)",
        year: 2025,
      }),
    ).toBe("UGC-NET Economics 2025");
  });
});
