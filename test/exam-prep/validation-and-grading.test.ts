import { describe, expect, it } from "vitest";
import {
  buildQuestionSlug,
  gradeMockAttempt,
  gradeSingleResponse,
  isQuestionIndexable,
  normalizeQuestionOptions,
} from "@/lib/exam-prep/validation";
import {
  getSubjectDefBySlug,
  INITIAL_SYLLABUS_SUBJECTS,
} from "@/lib/exam-prep/syllabus";
import { buildQaPageJsonLd } from "@/lib/exam-prep/jsonld";

describe("exam-prep syllabus taxonomy", () => {
  it("defines Paper 1, Commerce, and Management with 10 units each", () => {
    expect(INITIAL_SYLLABUS_SUBJECTS).toHaveLength(3);
    for (const subject of INITIAL_SYLLABUS_SUBJECTS) {
      expect(subject.units).toHaveLength(10);
      expect(subject.units.map((u) => u.unitNumber)).toEqual([
        1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
      ]);
    }
    expect(getSubjectDefBySlug("ugc-net-commerce")?.code).toBe("08");
    expect(getSubjectDefBySlug("ugc-net-management")?.code).toBe("17");
    expect(getSubjectDefBySlug("ugc-net-paper-1")?.paperKind).toBe("PAPER_1");
  });
});

describe("exam-prep SEO gating & helpers", () => {
  const validOptions = [
    { id: "1", label: "1", text: "Mann-Whitney U test" },
    { id: "2", label: "2", text: "One-sample t-test" },
  ];

  it("blocks thin or unverified questions from indexing", () => {
    expect(
      isQuestionIndexable({
        stem: "Which test is non-parametric for two independent samples?",
        options: validOptions,
        correctOptionIds: ["1"],
        answerStatus: "SINGLE",
        explanation: "Short explanation.",
        unitId: "unit-5",
      }),
    ).toBe(false);

    expect(
      isQuestionIndexable({
        stem: "Which test is non-parametric for two independent samples?",
        options: validOptions,
        correctOptionIds: ["1"],
        answerStatus: "SINGLE",
        explanation:
          "Mann-Whitney U test is the non-parametric analogue of the two-independent-sample t-test when normality assumptions are violated.",
        unitId: null,
      }),
    ).toBe(false);
  });

  it("allows complete, explained, unit-tagged questions (including dropped)", () => {
    expect(
      isQuestionIndexable({
        stem: "Which test is non-parametric for two independent samples?",
        options: validOptions,
        correctOptionIds: ["1"],
        answerStatus: "SINGLE",
        explanation:
          "Mann-Whitney U test compares rank sums across two independent groups and is the non-parametric analogue of the independent-samples t-test.",
        unitId: "unit-5",
      }),
    ).toBe(true);

    expect(
      isQuestionIndexable({
        stem: "Which of the following options applies when NTA drops a question?",
        options: validOptions,
        correctOptionIds: [],
        answerStatus: "DROPPED",
        explanation:
          "This question was officially marked as dropped in the NTA Final Answer Key, so full marks are awarded uniformly to all candidates.",
        unitId: "unit-5",
      }),
    ).toBe(true);
  });

  it("builds deterministic SEO slugs and normalizes options", () => {
    const slug = buildQuestionSlug(
      "ugc-net-commerce-june-2026",
      "Mann-Whitney U test is the analogue of which test?",
      "q79",
    );
    expect(slug).toBe(
      "ugc-net-commerce-june-2026-mann-whitney-u-test-is-the-analogue-of-which-test-q79",
    );

    expect(
      normalizeQuestionOptions([
        { label: "1", text: "Option A" },
        { label: "2", text: "" },
        null,
      ]),
    ).toEqual([
      {
        id: "1",
        label: "1",
        text: "Option A",
        imageUrl: null,
        externalOptionId: null,
      },
    ]);
  });

  it("emits valid QAPage JSON-LD", () => {
    const node = buildQaPageJsonLd({
      path: "/learn/questions/test-q1",
      questionText: "<p>What is the formula for operating leverage?</p>",
      answerText: "Contribution divided by EBIT.",
      upvoteCount: 12,
      answerCount: 3,
      authorName: "Dr. Rao",
      suggestedAnswers: [
        { text: "Also remember DOL = % change in EBIT / % change in Sales.", upvoteCount: 5 },
      ],
    });
    expect(node["@type"]).toBe("QAPage");
    expect((node.mainEntity as Record<string, unknown>)["@type"]).toBe("Question");
  });
});

describe("exam-prep CBT grading", () => {
  it("grades SINGLE, MULTIPLE, DROPPED, and negative-marked questions accurately", () => {
    const questions = [
      { id: "q1", correctOptionIds: ["2"], answerStatus: "SINGLE" as const, marks: 2, negativeMarks: 0 },
      { id: "q2", correctOptionIds: ["1", "3"], answerStatus: "MULTIPLE" as const, marks: 2, negativeMarks: 0.5 },
      { id: "q3", correctOptionIds: [], answerStatus: "DROPPED" as const, marks: 2, negativeMarks: 0 },
      { id: "q4", correctOptionIds: ["4"], answerStatus: "SINGLE" as const, marks: 2, negativeMarks: 0.5 },
    ];

    const summary = gradeMockAttempt(
      questions,
      new Map([
        ["q1", ["2"]],
        ["q2", ["3"]],
        ["q3", []],
        ["q4", ["1"]],
      ]),
    );

    expect(summary.totalQuestions).toBe(4);
    expect(summary.attemptedCount).toBe(3);
    expect(summary.correctCount).toBe(3);
    expect(summary.incorrectCount).toBe(1);
    // q1 (+2) + q2 (+2) + q3 (+2 dropped) + q4 (-0.5) = 5.5
    expect(summary.score).toBe(5.5);
    expect(summary.maxScore).toBe(8);
    expect(summary.accuracy).toBe(100);
  });

  it("rejects selecting an invalid extra option on MULTIPLE questions", () => {
    const res = gradeSingleResponse(
      { id: "q2", correctOptionIds: ["1", "3"], answerStatus: "MULTIPLE", marks: 2, negativeMarks: 0 },
      ["1", "2"],
    );
    expect(res.isCorrect).toBe(false);
    expect(res.awardedMarks).toBe(0);
  });
});
