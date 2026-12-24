import { describe, expect, it } from "vitest";
import {
  buildQuestionSlug,
  detectQuestionOptionCorruption,
  gradeMockAttempt,
  gradeSingleResponse,
  isNumericAnswerCorrect,
  isQuestionIndexable,
  normalizeQuestionOptions,
  stripOptionNumberPrefix,
  validateQuestionOptionsAndKey,
  validateQuestionAnswerKey,
} from "@/lib/exam-prep/validation";
import {
  getSubjectDefBySlug,
  INITIAL_SYLLABUS_SUBJECTS,
} from "@/lib/exam-prep/syllabus";
import { buildQaPageJsonLd } from "@/lib/exam-prep/jsonld";

describe("exam-prep syllabus taxonomy", () => {
  it("defines every syllabus subject with sequential units", () => {
    expect(INITIAL_SYLLABUS_SUBJECTS.length).toBeGreaterThan(0);
    for (const subject of INITIAL_SYLLABUS_SUBJECTS) {
      expect(subject.units.length).toBeGreaterThan(0);
      expect(subject.units.map((u) => u.unitNumber)).toEqual(
        subject.units.map((_, i) => i + 1),
      );
    }
    expect(getSubjectDefBySlug("ugc-net-commerce")?.code).toBe("08");
    expect(getSubjectDefBySlug("ugc-net-management")?.code).toBe("17");
    expect(getSubjectDefBySlug("ugc-net-paper-1")?.paperKind).toBe("PAPER_1");
    expect(getSubjectDefBySlug("csir-net-life-sciences")?.examType).toBe(
      "CSIR_NET",
    );
  });
});

describe("exam-prep SEO gating & helpers", () => {
  const validOptions = [
    { id: "1", label: "1", text: "Mann-Whitney U test" },
    { id: "2", label: "2", text: "One-sample t-test" },
  ];

  it("blocks thin, untagged, or unanswered questions from indexing", () => {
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

    expect(
      isQuestionIndexable({
        stem: "What is the interpretation of Kruskal-Wallis H statistic?",
        options: validOptions,
        correctOptionIds: [],
        answerStatus: "UNANSWERED",
        explanation:
          "Detailed commentary explaining the test and why this sample needs peer review.",
        unitId: "unit-5",
      }),
    ).toBe(false);
  });

  it("validates UNANSWERED questions with zero or multiple options while rejecting partial MCQs", () => {
    expect(validateQuestionOptionsAndKey([], [], "UNANSWERED")).toEqual({
      ok: true,
      options: [],
      correctOptionIds: [],
    });
    expect(
      validateQuestionOptionsAndKey(validOptions, ["1"], "UNANSWERED"),
    ).toEqual({
      ok: true,
      options: validOptions.map((o) => ({
        ...o,
        imageUrl: null,
        externalOptionId: null,
      })),
      correctOptionIds: [],
    });
    expect(
      validateQuestionOptionsAndKey([validOptions[0]], [], "UNANSWERED").ok,
    ).toBe(false);
    expect(validateQuestionOptionsAndKey(validOptions, [], "SINGLE").ok).toBe(
      false,
    );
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

  it("deduplicates options by id and text", () => {
    expect(
      normalizeQuestionOptions([
        { label: "1", text: "Option A", id: "1" },
        { label: "1", text: "Option A", id: "1" },
        { label: "2", text: "OPTION A", id: "2" },
        { label: "3", text: "Option B", id: "3" },
      ]),
    ).toEqual([
      {
        id: "1",
        label: "1",
        text: "Option A",
        imageUrl: null,
        externalOptionId: null,
      },
      {
        id: "3",
        label: "3",
        text: "Option B",
        imageUrl: null,
        externalOptionId: null,
      },
    ]);
  });

  describe("stripOptionNumberPrefix", () => {
    it("strips parenthesized number prefix", () => {
      expect(stripOptionNumberPrefix("(1) Mann-Whitney U test")).toBe("Mann-Whitney U test");
      expect(stripOptionNumberPrefix("(2) One-sample t-test")).toBe("One-sample t-test");
    });

    it("strips dotted number prefix", () => {
      expect(stripOptionNumberPrefix("1. Mann-Whitney U test")).toBe("Mann-Whitney U test");
      expect(stripOptionNumberPrefix("2. One-sample t-test")).toBe("One-sample t-test");
    });

    it("strips closing-paren number prefix", () => {
      expect(stripOptionNumberPrefix("3) Kruskal-Wallis H test")).toBe("Kruskal-Wallis H test");
      expect(stripOptionNumberPrefix("4) Wilcoxon test")).toBe("Wilcoxon test");
    });

    it("handles extra whitespace after prefix", () => {
      expect(stripOptionNumberPrefix("(1)   Mann-Whitney U test")).toBe("Mann-Whitney U test");
    });

    it("does not strip numbers that are part of the answer content", () => {
      expect(stripOptionNumberPrefix("The answer is 42")).toBe("The answer is 42");
      expect(stripOptionNumberPrefix("Option 1 is correct")).toBe("Option 1 is correct");
      expect(stripOptionNumberPrefix("100 ml of water")).toBe("100 ml of water");
    });

    it("leaves already-clean text unchanged", () => {
      expect(stripOptionNumberPrefix("Mann-Whitney U test")).toBe("Mann-Whitney U test");
      expect(stripOptionNumberPrefix("")).toBe("");
    });
  });

  describe("exam-prep option corruption guards", () => {
    const validOptions = [
      { id: "1", label: "1", text: "Mann-Whitney U test" },
      { id: "2", label: "2", text: "One-sample t-test" },
      { id: "3", label: "3", text: "Kruskal-Wallis H test" },
      { id: "4", label: "4", text: "Wilcoxon signed-rank test" },
    ];

    const cleanStem = "Which non-parametric test compares two independent samples?";
    const longStem =
      "Which non-parametric test compares two independent samples when the normality assumption is violated and ranks are used instead of raw values?";

    it("accepts a clean question with distinct short options", () => {
      expect(
        detectQuestionOptionCorruption({ stem: cleanStem, options: validOptions }),
      ).toEqual({ ok: true });
    });

    it("rejects when an option contains the full question stem", () => {
      const corrupted = [
        ...validOptions.slice(0, 3),
        { id: "4", label: "4", text: cleanStem },
      ];
      const res = detectQuestionOptionCorruption({
        stem: cleanStem,
        options: corrupted,
      });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error).toContain('Option "4" contains the full question stem');
    });

    it("rejects when an option contains a large leading chunk of the stem", () => {
      const corrupted = [
        ...validOptions.slice(0, 3),
        { id: "4", label: "4", text: longStem.slice(0, 75) + " trailing garbage" },
      ];
      const res = detectQuestionOptionCorruption({
        stem: longStem,
        options: corrupted,
      });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toContain(
          'Option "4" contains a large portion of the question stem',
        );
      }
    });

    it("rejects when an option text is absurdly long", () => {
      const longOption = "x".repeat(500);
      const corrupted = [
        ...validOptions.slice(0, 3),
        { id: "4", label: "4", text: longOption },
      ];
      const res = detectQuestionOptionCorruption({
        stem: cleanStem,
        options: corrupted,
      });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error).toContain('Option "4" text is too long');
    });

    it("rejects when a single option holds multiple merged alternatives (option 4 case)", () => {
      const merged = [
        { id: "1", label: "1", text: "A" },
        { id: "2", label: "2", text: "B" },
        { id: "3", label: "3", text: "C" },
        {
          id: "4",
          label: "4",
          text:
            "1. Mann-Whitney U test 2. One-sample t-test 3. Kruskal-Wallis H test 4. Wilcoxon signed-rank test",
        },
      ];
      const res = detectQuestionOptionCorruption({
        stem: cleanStem,
        options: merged,
      });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toContain(
          'Option "4" appears to contain multiple merged options',
        );
      }
    });

    it("rejects when all options are identical (options collapsed into one)", () => {
      const dup = validOptions.map((o, i) => ({ ...o, id: String(i + 1), text: "Same answer" }));
      const res = detectQuestionOptionCorruption({
        stem: cleanStem,
        options: dup,
      });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error).toContain("All options are identical");
    });

    it("integrates into validateQuestionOptionsAndKey when stem is supplied", () => {
      const corrupted = [
        ...validOptions.slice(0, 3),
        { id: "4", label: "4", text: cleanStem },
      ];
      const res = validateQuestionOptionsAndKey(
        corrupted,
        ["4"],
        "SINGLE",
        cleanStem,
      );
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toContain('Option "4" contains the full question stem');
      }
    });

    it("does not flag valid longer options for assertion-reason style stems", () => {
      const res = detectQuestionOptionCorruption({
        stem: "Assertion: A is true. Reason: R explains A.",
        options: [
          { id: "1", label: "1", text: "Both A and R are true and R is the correct explanation of A" },
          { id: "2", label: "2", text: "Both A and R are true but R is not the correct explanation of A" },
          { id: "3", label: "3", text: "A is true but R is false" },
          { id: "4", label: "4", text: "A is false but R is true" },
        ],
      });
      expect(res.ok).toBe(true);
    });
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
        {
          text: "Also remember DOL = % change in EBIT / % change in Sales.",
          upvoteCount: 5,
        },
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

  it("never penalizes UNANSWERED questions if encountered", () => {
    const res = gradeSingleResponse(
      { id: "q5", correctOptionIds: [], answerStatus: "UNANSWERED", marks: 2, negativeMarks: 0.5 },
      ["1"],
    );
    expect(res.isCorrect).toBe(false);
    expect(res.awardedMarks).toBe(0);
  });

  it("grades numeric exact values and accepted ranges, including range text", () => {
    expect(isNumericAnswerCorrect("1", "1 to 1", [{ min: 1, max: 1 }])).toBe(true);
    expect(isNumericAnswerCorrect("1.25", null, [{ min: 1, max: 1.5 }])).toBe(true);
    expect(isNumericAnswerCorrect("1.51", null, [{ min: 1, max: 1.5 }])).toBe(false);
    expect(isNumericAnswerCorrect("1 to 1", "1 to 1")).toBe(false);
    expect(isNumericAnswerCorrect("", "1", null)).toBe(false);
  });

  it("grades numeric mock responses from the server answer key", () => {
    const q = {
      id: "nat-1",
      questionType: "NUMERIC_ENTRY",
      correctOptionIds: [],
      correctAnswerText: "1 to 1",
      acceptedAnswers: [{ min: 1, max: 1 }],
      answerStatus: "SINGLE" as const,
      marks: 2,
      negativeMarks: 0,
    };
    expect(gradeSingleResponse(q, ["1"])).toMatchObject({ isCorrect: true, awardedMarks: 2 });
    expect(gradeSingleResponse(q, ["2"])).toMatchObject({ isCorrect: false, awardedMarks: 0 });
    expect(gradeSingleResponse({ ...q, negativeMarks: 0.5 }, ["2"]).awardedMarks).toBe(-0.5);
  });

  it("validates NAT keys without choice options and keeps unkeyed NAT questions unanswered", () => {
    expect(validateQuestionAnswerKey({
      questionType: "NUMERIC_ENTRY", options: [], correctOptionIds: [],
      correctAnswerText: "1 to 1", answerStatus: "SINGLE",
    })).toMatchObject({ ok: true, correctAnswerText: "1 to 1", acceptedAnswers: [{ min: 1, max: 1 }], options: [] });
    expect(validateQuestionAnswerKey({
      questionType: "NUMERIC_ENTRY", options: [], correctOptionIds: [],
      correctAnswerText: null, answerStatus: "SINGLE",
    })).toMatchObject({ ok: true, answerStatus: "UNANSWERED" });
    expect(validateQuestionAnswerKey({
      questionType: "NUMERIC_ENTRY", options: [], correctOptionIds: [],
      acceptedAnswers: [{ min: -1, max: 1 }], answerStatus: "UNANSWERED",
    })).toMatchObject({ ok: true, answerStatus: "SINGLE", correctAnswerText: "-1 to 1" });
  });

  it("requires an exact option set for GATE multiple-answer questions", () => {
    const question = {
      id: "msq-1", questionType: "MULTIPLE_ANSWER", correctOptionIds: ["A", "C"],
      answerStatus: "MULTIPLE" as const, marks: 2, negativeMarks: 0,
    };
    expect(gradeSingleResponse(question, ["A", "C"]).isCorrect).toBe(true);
    expect(gradeSingleResponse(question, ["A"]).isCorrect).toBe(false);
    expect(gradeSingleResponse(question, ["A", "B", "C"]).isCorrect).toBe(false);
  });
});
