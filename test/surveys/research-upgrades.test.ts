import { describe, expect, it } from "vitest";
import {
  computeNumericStats,
  extractNumericAnswers,
  computeCronbachAlpha,
  computeSpeederSet,
  generateApaMethodsParagraph,
} from "@/lib/surveys/stats";
import {
  evaluateScreenOut,
  interpolatePiping,
  assignRandomizerGroups,
  extractPanelParams,
} from "@/lib/surveys/logic";
import { buildRawData, buildSpssSyntax, buildNumericCsv } from "@/lib/surveys/export";
import { VALIDATED_SCALES, instantiateScalePreset } from "@/lib/surveys/scales";

describe("survey descriptive statistics & reliability", () => {
  it("computes mean, median, sample SD, min, max", () => {
    const stats = computeNumericStats([2, 4, 4, 4, 5, 5, 7, 9]);
    expect(stats).toEqual({
      n: 8,
      mean: 5,
      median: 4.5,
      sd: 2.14,
      min: 2,
      max: 9,
    });
  });

  it("returns null for empty or non-numeric input", () => {
    expect(computeNumericStats([])).toBeNull();
    expect(extractNumericAnswers([{ value: "abc" }, { value: "" }, { value: null }])).toEqual([]);
  });

  it("computes Cronbach alpha for a consistent Likert matrix", () => {
    const alpha = computeCronbachAlpha([
      [1, 1, 1],
      [2, 2, 2],
      [3, 3, 4],
      [4, 4, 4],
      [5, 5, 5],
    ]);
    expect(alpha).not.toBeNull();
    expect(alpha!).toBeGreaterThan(0.95);
  });

  it("flags speeders below 1/3 median duration", () => {
    const { medianSeconds, speederIds } = computeSpeederSet([
      { id: "r1", durationSeconds: 4 },
      { id: "r2", durationSeconds: 90 },
      { id: "r3", durationSeconds: 100 },
      { id: "r4", durationSeconds: 110 },
      { id: "r5", durationSeconds: 120 },
    ]);
    expect(medianSeconds).toBe(100);
    expect(speederIds.has("r1")).toBe(true);
    expect(speederIds.has("r2")).toBe(false);
  });

  it("generates an APA 7th Methods paragraph with IRB and exclusions", () => {
    const text = generateApaMethodsParagraph({
      title: "AI Adoption Study",
      totalResponses: 240,
      institutionName: "Oxford Lab",
      irbProtocolId: "IRB-2026-99",
      consentRequired: true,
      medianSeconds: 180,
      speederCount: 5,
      failedAttentionCount: 3,
      screenedOutCount: 2,
    });
    expect(text).toContain("AI Adoption Study");
    expect(text).toContain("IRB-2026-99");
    expect(text).toContain("N = 240");
    expect(text).toContain("5 flagged as speeders");
    expect(text).toContain("3 failing embedded attention check");
    expect(text).toContain("2 ineligible via screening logic");
  });
});

describe("survey screen-out, piping, A/B randomizer & panel params", () => {
  it("evaluates disqualify rules cleanly", () => {
    const questions = [
      {
        id: "q1",
        order: 0,
        skipLogic: [{ operator: "equals", value: "under_18", skipToOrder: 1, action: "disqualify" }],
      },
    ];
    expect(evaluateScreenOut(questions, () => "under_18")).toEqual({
      screenedOut: true,
      reasonQuestionId: "q1",
    });
    expect(evaluateScreenOut(questions, () => "18_plus")).toEqual({
      screenedOut: false,
    });
  });

  it("interpolates {{Q1}} answer piping using option labels", () => {
    const questions = [
      {
        id: "q1",
        order: 0,
        options: [{ value: "python", label: "Python" }],
      },
    ];
    expect(interpolatePiping("Why do you use {{Q1}}?", questions, () => "python")).toBe(
      "Why do you use Python?",
    );
    expect(interpolatePiping("Why do you use {{Q1}}?", questions, () => undefined)).toBe(
      "Why do you use ___?",
    );
  });

  it("deterministically assigns one block per A/B randomizer group", () => {
    const blocks = [
      { id: "b1", title: "Control", order: 0, randomizerGroup: "exp1" },
      { id: "b2", title: "Treatment", order: 1, randomizerGroup: "exp1" },
      { id: "b3", title: "Demographics", order: 2, randomizerGroup: null },
    ];
    const result = assignRandomizerGroups(blocks, 42);
    expect(result.excludedBlockIds.size).toBe(1);
    expect(result.excludedBlockIds.has("b3")).toBe(false);
    expect(result.assignedCondition).toMatch(/^exp1:(Control|Treatment)$/);
  });

  it("extracts allowed panel query params and drops unknown keys", () => {
    const params = new URLSearchParams("PROLIFIC_PID=abc123&STUDY_ID=s1&evil=xss");
    expect(extractPanelParams(params)).toEqual({
      PROLIFIC_PID: "abc123",
      STUDY_ID: "s1",
    });
  });
});

describe("SPSS syntax, numeric CSV & validated scale library", () => {
  const sampleSurvey = {
    title: "Trust's Study",
    privacy: "ANONYMOUS" as const,
    timestampPrivacy: "DAY" as const,
    questions: [
      {
        id: "q1",
        type: "MULTIPLE_CHOICE",
        title: "Do you consent?",
        required: true,
        order: 0,
        minValue: null,
        maxValue: null,
        archivedAt: null,
        shuffleOptions: false,
        skipLogic: null,
        columnLabels: null,
        options: [
          { value: "yes", label: "Yes", order: 0 },
          { value: "no", label: "No", order: 1 },
        ],
      },
    ],
  };

  it("builds valid SPSS .sps syntax with escaped quotes and missing codes", () => {
    const sps = buildSpssSyntax(sampleSurvey);
    expect(sps).toContain("Trust''s Study");
    expect(sps).toContain("VARIABLE LABELS Q1");
    expect(sps).toContain("1 'Yes'");
    expect(sps).toContain("MISSING VALUES Q1 (-99, -98).");
  });

  it("builds numeric CSV respecting timestampPrivacy = DAY", () => {
    const csv = buildNumericCsv(sampleSurvey, [
      {
        id: "r1",
        createdAt: new Date("2026-12-24T12:34:56.000Z"),
        editedAt: null,
        startedAt: new Date("2026-12-24T12:30:00.000Z"),
        completedAt: new Date("2026-12-24T12:34:56.000Z"),
        consentedAt: null,
        isAnonymous: true,
        assignedCondition: "exp1:Treatment",
        screenedOut: false,
        respondent: null,
        answers: [{ questionId: "q1", value: "yes" }],
      },
    ]);
    expect(csv).toContain("2026-12-24,");
    expect(csv).not.toContain("T12:34:56");
    expect(csv).toContain("exp1:Treatment");
    expect(csv).toContain(",1");
  });

  it("instantiates validated academic scale presets cleanly", () => {
    const sus = VALIDATED_SCALES.find((s) => s.id === "sus-10")!;
    let counter = 0;
    const qs = instantiateScalePreset(sus, "blk_1", 5, () => `new_${++counter}`);
    expect(qs).toHaveLength(1);
    expect(qs[0].options).toHaveLength(10);
    expect(qs[0].blockId).toBe("blk_1");
    expect(qs[0].order).toBe(5);
  });

  it("buildRawData respects timestampPrivacy and appends condition, screen-out, and URL meta columns", () => {
    const rows = buildRawData(
      { ...sampleSurvey, timestampPrivacy: "DAY" },
      [
        {
          id: "r1",
          createdAt: new Date("2026-12-24T12:34:56.000Z"),
          editedAt: null,
          startedAt: new Date("2026-12-24T12:30:00.000Z"),
          completedAt: new Date("2026-12-24T12:34:56.000Z"),
          consentedAt: null,
          isAnonymous: true,
          assignedCondition: "exp1:Control",
          screenedOut: true,
          meta: { PROLIFIC_PID: "P123", STUDY_ID: "S9" },
          respondent: null,
          answers: [{ questionId: "q1", value: "yes" }],
        },
      ],
      false,
      true,
    );
    const [header, row] = rows;
    expect(header).toContain("assigned_condition");
    expect(header).toContain("screened_out");
    expect(header).toContain("PROLIFIC_PID");
    expect(header).toContain("STUDY_ID");
    expect(row[1]).toBe("2026-12-24");
    expect(row).toContain("exp1:Control");
    expect(row).toContain("true");
    expect(row).toContain("P123");
    expect(row).toContain("S9");
  });

  it("buildNumericCsv includes allowlisted URL meta columns", () => {
    const csv = buildNumericCsv(sampleSurvey, [
      {
        id: "r1",
        createdAt: new Date("2026-12-24T12:34:56.000Z"),
        editedAt: null,
        startedAt: new Date("2026-12-24T12:30:00.000Z"),
        completedAt: new Date("2026-12-24T12:34:56.000Z"),
        consentedAt: null,
        isAnonymous: true,
        meta: { PROLIFIC_PID: "P999" },
        respondent: null,
        answers: [{ questionId: "q1", value: "yes" }],
      },
    ]);
    expect(csv).toContain("PROLIFIC_PID");
    expect(csv).toContain("P999");
  });
});
