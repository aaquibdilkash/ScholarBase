import { z } from "zod";
import type { QuestionAnswerStatus } from "@prisma/client";
import { stripHtmlTags } from "@/lib/html";
import {
  MAX_QUESTION_ANSWER,
  MAX_QUESTION_EXPLANATION,
  MAX_QUESTION_OPTION_TEXT,
  MAX_QUESTION_STEM,
  MAX_QUESTION_TOPIC,
} from "@/lib/constants";

export const questionOptionSchema = z
  .object({
    id: z.string().min(1).max(32),
    label: z.string().min(1).max(16),
    text: z.string().max(2000),
    imageUrl: z.string().url().optional().nullable(),
    externalOptionId: z.string().max(64).optional().nullable(),
  })
  .refine((opt) => opt.text.trim().length > 0 || Boolean(opt.imageUrl), {
    message: "Option must have text or an image.",
  });

export type QuestionOption = z.infer<typeof questionOptionSchema>;

export const createExamQuestionSchema = z.object({
  subjectId: z.string().min(1),
  unitId: z.string().optional().nullable(),
  paperId: z.string().optional().nullable(),
  questionGroupId: z.string().optional().nullable(),
  examType: z.enum(["UGC_NET", "CSIR_NET", "GATE", "SET", "BET", "OTHER"]).default("UGC_NET"),
  paperKind: z.enum(["PAPER_1", "PAPER_2", "COMBINED"]).default("PAPER_2"),
  questionNumber: z.number().int().positive().max(500).optional().nullable(),
  externalQuestionId: z.string().max(64).optional().nullable(),
  topic: z.string().trim().max(MAX_QUESTION_TOPIC).optional().nullable(),
  questionType: z
    .enum([
      "SINGLE_CHOICE",
      "MULTI_STATEMENT",
      "ASSERTION_REASON",
      "MATCH_THE_FOLLOWING",
      "SEQUENCE_ORDER",
      "PASSAGE_BASED",
      "DATA_INTERPRETATION",
      "MULTIPLE_ANSWER",
      "NUMERIC_ENTRY",
    ])
    .default("SINGLE_CHOICE"),
  marks: z.number().int().min(1).max(20).default(2),
  negativeMarks: z.number().min(0).max(10).default(0),
  stem: z.string().trim().min(10).max(MAX_QUESTION_STEM * 4),
  imageUrl: z.string().url().optional().nullable(),
  imageAlt: z.string().max(256).optional().nullable(),
  options: z.array(questionOptionSchema).max(8),
  correctOptionIds: z.array(z.string().min(1)).max(8).default([]),
  correctAnswerText: z.string().trim().max(128).optional().nullable(),
  acceptedAnswers: z.array(z.union([
    z.object({ min: z.number().finite(), max: z.number().finite() }).refine((r) => r.min <= r.max),
    z.object({ options: z.array(z.string().min(1)).max(8) }),
  ])).optional().nullable(),
  answerStatus: z
    .enum(["SINGLE", "MULTIPLE", "DROPPED", "UNANSWERED"])
    .default("SINGLE"),
  explanation: z.string().trim().max(MAX_QUESTION_EXPLANATION * 4).optional().nullable(),
  sourceNotes: z.string().trim().max(512).optional().nullable(),
});

export const updateExamQuestionSchema = createExamQuestionSchema.extend({
  questionId: z.string().min(1),
});

export const createQuestionAnswerSchema = z.object({
  questionId: z.string().min(1),
  content: z.string().trim().min(10).max(MAX_QUESTION_ANSWER * 4),
  proposedOptionIds: z.array(z.string().min(1).max(32)).max(8).default([]),
});

export const updateQuestionAnswerSchema = z.object({
  answerId: z.string().min(1),
  content: z.string().trim().min(10).max(MAX_QUESTION_ANSWER * 4),
  proposedOptionIds: z.array(z.string().min(1).max(32)).max(8).default([]),
});

export const startMockAttemptSchema = z.object({
  paperId: z.string().optional().nullable(),
  subjectId: z.string().optional().nullable(),
  unitId: z.string().optional().nullable(),
  examType: z.enum(["UGC_NET", "CSIR_NET", "GATE", "SET", "BET", "OTHER"]).default("UGC_NET"),
  mode: z.enum(["FULL_MOCK", "PYQ_PAPER", "UNIT_PRACTICE"]).default("PYQ_PAPER"),
  questionCount: z.number().int().min(5).max(150).optional(),
  fresh: z.boolean().optional(),
});

export const submitMockAttemptSchema = z.object({
  attemptId: z.string().min(1),
  timeTakenSeconds: z.number().int().min(0).max(36000),
  responses: z.array(
    z.object({
      questionId: z.string().min(1),
      selectedOptionIds: z.array(z.string().min(1)).max(8),
      isMarkedForReview: z.boolean().default(false),
      timeSpentSeconds: z.number().int().min(0).max(36000).default(0),
    }),
  ),
});

/** Build a clean, deterministic SEO slug from prefix + stem snippet. */
export function buildQuestionSlug(
  prefix: string,
  stem: string,
  suffix?: string | number | null,
): string {
  const clean = (value: string, maxLen: number) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, maxLen)
      .replace(/-+$/g, "");

  const p = clean(prefix, 48) || "pyq";
  const s = clean(stem, 56) || "question";
  const tail = suffix != null ? `-${clean(String(suffix), 16)}` : "";
  return `${p}-${s}${tail}`;
}

/**
 * Normalize raw JSON options into an ordered `QuestionOption[]` array so UI
 * components and graders never crash on malformed legacy payloads.
 */
export function normalizeQuestionOptions(raw: unknown): QuestionOption[] {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const seenTexts = new Set<string>();
  return raw
    .map((item, idx): QuestionOption | null => {
      if (!item || typeof item !== "object") return null;
      const obj = item as Record<string, unknown>;
      const label = String(obj.label ?? idx + 1).trim();
      const id = String(obj.id ?? obj.label ?? idx + 1).trim();
      let text = String(obj.text ?? "").trim();
      // The UI renders `label` (1, 2, 3, 4) as the option number badge, so
      // strip any leading option-number prefix already embedded in the text
      // (e.g. "(1) Mann-Whitney...", "1. Mann-Whitney...", "2) Mann-Whitney...")
      // to avoid showing duplicate option numbers.
      text = stripOptionNumberPrefix(text);
      const imageUrl = typeof obj.imageUrl === "string" ? obj.imageUrl : null;
      if (!id || (!text && !imageUrl)) return null;
      const normText = text.toLowerCase();
      if (seenIds.has(id)) return null;
      if (text && seenTexts.has(normText)) return null;
      seenIds.add(id);
      if (text) seenTexts.add(normText);
      return {
        id,
        label,
        text,
        imageUrl,
        externalOptionId:
          typeof obj.externalOptionId === "string" ? obj.externalOptionId : null,
      };
    })
    .filter((item): item is QuestionOption => item !== null);
}

/**
 * Strip a leading option-number prefix from option text so the UI's own
 * option label badge is not duplicated:
 *  "(1) text" → "text"
 *  "1. text" → "text"
 *  "2) text" → "text"
 * Only strips when the prefix is at the very start, followed by the option
 * content, to avoid mangling numbers that are part of the actual answer.
 */
export function stripOptionNumberPrefix(text: string): string {
  return text.replace(/^(?:\(\s*\d{1,2}\s*\)|\d{1,2}\s*[.)])\s+/, "").trim();
}

/**
 * Detect option/stem corruption patterns that indicate an extraction or import
 * error rather than a real question. Any of these means the payload must be
 * rejected before it reaches the database:
 *  - an option's text is absurdly long (a question stem dumped into an option),
 *  - the question stem (or a large leading chunk of it) appears inside an
 *    option's text (question merged into an option),
 *  - a single option contains 3+ numbered alternatives (all options merged
 *    into one option, e.g. option 4),
 *  - all options are identical (options collapsed into one).
 */
export function detectQuestionOptionCorruption(input: {
  stem: string;
  options: QuestionOption[];
}): { ok: true } | { ok: false; error: string } {
  const cleanStem = stripHtmlTags(input.stem).replace(/\s+/g, " ").trim();
  const stemLead = cleanStem.slice(0, 70);

  // Count how many options contain 3+ numbered sequences. If ALL options are
  // numbered sequences, it is a legitimate SEQUENCE_ORDER question, not
  // corruption. Corruption is when ONE option absorbs all alternatives.
  const numberedFlags = input.options.map((opt) => {
    const clean = opt.text.replace(/\s+/g, " ").trim();
    const numbered = clean.match(/(?:^|[.\s-])\d{1,2}\.\s+\S+/g);
    return numbered && numbered.length >= 3;
  });
  const numberedCount = numberedFlags.filter(Boolean).length;

  for (let i = 0; i < input.options.length; i++) {
    const opt = input.options[i];
    const clean = opt.text.replace(/\s+/g, " ").trim();

    if (clean.length > MAX_QUESTION_OPTION_TEXT) {
      return {
        ok: false,
        error: `Option "${opt.label}" text is too long to be an answer option.`,
      };
    }
    if (cleanStem.length >= 20 && clean.includes(cleanStem)) {
      return {
        ok: false,
        error: `Option "${opt.label}" contains the full question stem.`,
      };
    }
    if (stemLead.length >= 40 && clean.includes(stemLead)) {
      return {
        ok: false,
        error: `Option "${opt.label}" contains a large portion of the question stem.`,
      };
    }
    // Only flag "multiple merged options" when not all options are sequences.
    if (
      numberedFlags[i] &&
      numberedCount < input.options.length &&
      numberedCount <= Math.ceil(input.options.length / 2)
    ) {
      return {
        ok: false,
        error: `Option "${opt.label}" appears to contain multiple merged options.`,
      };
    }
  }

  if (input.options.length >= 3) {
    const normalized = input.options.map((o) =>
      o.text.replace(/\s+/g, " ").trim().toLowerCase(),
    );
    if (new Set(normalized).size === 1 && normalized[0].length > 0) {
      return {
        ok: false,
        error: "All options are identical — options may have been merged into one.",
      };
    }
  }

  return { ok: true };
}

/**
 * Validate question options + answer key consistency uniformly across create
 * and update flows:
 * - `UNANSWERED` allows open conceptual questions (`0` options) or unkeyed
 *   MCQs (`>= 2` options) with `correctOptionIds = []`.
 * - Keyed questions (`SINGLE` / `MULTIPLE` / `DROPPED`) require `>= 2` options
 *   and (unless `DROPPED`) at least one valid matching `correctOptionIds`.
 * - Rejects corrupted payloads where a question stem or multiple options were
 *   merged into a single option (e.g. everything landing in option 4).
 */
export function validateQuestionOptionsAndKey(
  rawOptions: unknown,
  correctOptionIds: readonly string[],
  answerStatus: QuestionAnswerStatus,
  stem: string = "",
):
  | { ok: true; options: QuestionOption[]; correctOptionIds: string[] }
  | { ok: false; error: string } {
  const options = normalizeQuestionOptions(rawOptions);
  if (answerStatus === "UNANSWERED") {
    if (options.length === 1) {
      return {
        ok: false,
        error:
          "Provide at least 2 options for an MCQ, or leave options blank for an open question.",
      };
    }
    return { ok: true, options, correctOptionIds: [] };
  }

  if (options.length < 2) {
    return { ok: false, error: "Provide at least 2 valid answer options." };
  }
  if (answerStatus === "DROPPED") {
    return { ok: true, options, correctOptionIds: [] };
  }

  const corruption = detectQuestionOptionCorruption({ stem, options });
  if (!corruption.ok) {
    return { ok: false, error: corruption.error };
  }

  const uniqueKeys = [...new Set(correctOptionIds.filter(Boolean))];
  if (uniqueKeys.length === 0) {
    return {
      ok: false,
      error: "Mark at least one option as the official answer.",
    };
  }
  const optionIds = new Set(options.map((option) => option.id));
  if (!uniqueKeys.every((id) => optionIds.has(id))) {
    return {
      ok: false,
      error: "The correct option must match one of the answer options.",
    };
  }
  return { ok: true, options, correctOptionIds: uniqueKeys };
}

export function validateQuestionAnswerKey(input: {
  questionType: string;
  options: unknown;
  correctOptionIds: readonly string[];
  correctAnswerText?: string | null;
  acceptedAnswers?: unknown;
  answerStatus: QuestionAnswerStatus;
  stem?: string;
}) {
  if (input.questionType !== "NUMERIC_ENTRY") {
    const result = validateQuestionOptionsAndKey(
      input.options,
      input.correctOptionIds,
      input.answerStatus,
      input.stem,
    );
    return result.ok
      ? { ...result, correctAnswerText: null, acceptedAnswers: Array.isArray(input.acceptedAnswers) ? input.acceptedAnswers : null }
      : result;
  }
  if (input.answerStatus === "DROPPED") {
    return { ok: true as const, options: [] as QuestionOption[], correctOptionIds: [], correctAnswerText: null, acceptedAnswers: null };
  }
  const suppliedAnswerText = input.correctAnswerText?.trim() ?? "";
  let correctAnswerText = suppliedAnswerText;
  const answerRange = correctAnswerText.match(/^\s*(-?\d+(?:\.\d+)?)\s*(?:to|–|-)\s*(-?\d+(?:\.\d+)?)\s*$/i);
  let acceptedAnswers = Array.isArray(input.acceptedAnswers) ? input.acceptedAnswers : null;
  if (!acceptedAnswers && answerRange && Number(answerRange[1]) <= Number(answerRange[2])) {
    acceptedAnswers = [{ min: Number(answerRange[1]), max: Number(answerRange[2]) }];
  }
  const hasNumericKey =
    (correctAnswerText.length > 0 && Number.isFinite(Number(correctAnswerText))) ||
    Boolean(answerRange && Number(answerRange[1]) <= Number(answerRange[2])) ||
    (Array.isArray(acceptedAnswers) && acceptedAnswers.some((range) =>
      Boolean(range) && typeof range === "object" &&
      typeof (range as { min?: unknown }).min === "number" &&
      typeof (range as { max?: unknown }).max === "number" &&
      Number.isFinite((range as { min: number }).min) &&
      Number.isFinite((range as { max: number }).max) &&
      (range as { min: number }).min <= (range as { max: number }).max,
    ));
  if (!hasNumericKey && !suppliedAnswerText && !acceptedAnswers?.length) {
    return { ok: true as const, options: [] as QuestionOption[], correctOptionIds: [], correctAnswerText: null, acceptedAnswers: null, answerStatus: "UNANSWERED" as const };
  }
  if (!hasNumericKey) return { ok: false as const, error: "Enter a valid numeric answer or accepted range." };
  if (acceptedAnswers?.some((range) =>
    !range || typeof range !== "object" ||
    typeof (range as { min?: unknown }).min !== "number" ||
    typeof (range as { max?: unknown }).max !== "number" ||
    !Number.isFinite((range as { min: number }).min) ||
    !Number.isFinite((range as { max: number }).max) ||
    (range as { min: number }).min > (range as { max: number }).max,
  )) return { ok: false as const, error: "Each numeric lower limit must be less than or equal to its upper limit." };
  if (acceptedAnswers?.length) {
    correctAnswerText = acceptedAnswers
      .map((range) => `${(range as { min: number }).min} to ${(range as { max: number }).max}`)
      .join("; ");
  }
  return {
    ok: true as const,
    options: [] as QuestionOption[],
    correctOptionIds: [],
    correctAnswerText: acceptedAnswers?.length
      ? acceptedAnswers.map((range) => `${(range as { min: number }).min} to ${(range as { max: number }).max}`).join("; ")
      : correctAnswerText,
    acceptedAnswers,
    ...(acceptedAnswers?.length ? { answerStatus: "SINGLE" as const } : {}),
  };
}

/**
 * Strict SEO indexing gate: prevents thin MCQs from polluting the sitemap.
 * Requires complete stem, >= 2 options, verified/dropped answer state,
 * substantive original explanation (>= 80 chars), and no canonical duplicate.
 */
export function isQuestionIndexable(input: {
  isDeleted?: boolean;
  isFrozen?: boolean;
  canonicalQuestionId?: string | null;
  stem: string;
  options: unknown;
  correctOptionIds: readonly string[];
  answerStatus: QuestionAnswerStatus;
  explanation?: string | null;
  unitId?: string | null;
  questionType?: string | null;
  correctAnswerText?: string | null;
}): boolean {
  if (
    input.isDeleted ||
    input.isFrozen ||
    input.canonicalQuestionId ||
    input.answerStatus === "UNANSWERED"
  ) {
    return false;
  }
  if (stripHtmlTags(input.stem).trim().length < 20) return false;
  const isNumeric = input.questionType === "NUMERIC_ENTRY";
  if (!isNumeric) {
    const opts = normalizeQuestionOptions(input.options);
    if (opts.length < 2) return false;
    if (input.answerStatus !== "DROPPED" && input.correctOptionIds.length === 0) {
      return false;
    }
  } else if (
    input.answerStatus !== "DROPPED" &&
    !(input.correctAnswerText && input.correctAnswerText.trim())
  ) {
    return false;
  }
  if (!input.explanation || stripHtmlTags(input.explanation).trim().length < 80) {
    return false;
  }
  return Boolean(input.unitId);
}

export interface GradableQuestion {
  id: string;
  correctOptionIds: readonly string[];
  answerStatus: QuestionAnswerStatus;
  marks: number;
  negativeMarks: number;
  questionType?: string | null;
  correctAnswerText?: string | null;
  acceptedAnswers?: unknown;
}

export function isNumericAnswerCorrect(
  raw: string,
  correctAnswerText?: string | null,
  acceptedAnswers?: unknown,
): boolean {
  const value = Number(raw.trim());
  if (!raw.trim() || !Number.isFinite(value)) return false;
  const ranges = Array.isArray(acceptedAnswers)
    ? acceptedAnswers.filter(
        (range): range is { min: number; max: number } =>
          Boolean(range) && typeof range === "object" &&
          typeof (range as { min?: unknown }).min === "number" &&
          typeof (range as { max?: unknown }).max === "number" &&
          Number.isFinite((range as { min: number }).min) &&
          Number.isFinite((range as { max: number }).max),
      )
    : [];
  if (ranges.length > 0) return ranges.some(({ min, max }) => value >= min - 1e-9 && value <= max + 1e-9);
  const exact = correctAnswerText?.trim();
  if (!exact) return false;
  const target = Number(exact);
  return Number.isFinite(target) && Math.abs(value - target) <= 1e-9;
}

export function isOptionAnswerSetCorrect(
  selected: readonly string[],
  correct: readonly string[],
  acceptedAnswers?: unknown,
): boolean {
  const selectedSet = new Set(selected);
  const matches = (candidate: readonly string[]) =>
    selectedSet.size === candidate.length && candidate.every((id) => selectedSet.has(id));
  if (matches(correct)) return true;
  return Array.isArray(acceptedAnswers) && acceptedAnswers.some(
    (alternative) => Boolean(alternative) && typeof alternative === "object" &&
      Array.isArray((alternative as { options?: unknown }).options) &&
      matches((alternative as { options: unknown[] }).options.filter((id): id is string => typeof id === "string")),
  );
}

export interface QuestionGradeOutcome {
  questionId: string;
  attempted: boolean;
  isCorrect: boolean;
  awardedMarks: number;
}

export interface AttemptGradeSummary {
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  score: number;
  maxScore: number;
  accuracy: number;
  outcomes: QuestionGradeOutcome[];
}

/**
 * Grade a single question response against NTA rules:
 * - DROPPED questions award full marks to everyone who appears (standard NTA rule).
 * - MULTIPLE-correct keys accept any of the valid official options selected.
 * - SINGLE keys require exact match.
 */
export function gradeSingleResponse(
  question: GradableQuestion,
  selectedOptionIds: readonly string[],
): QuestionGradeOutcome {
  const uniqueSelected = [...new Set(selectedOptionIds.filter(Boolean))];
  if (question.answerStatus === "DROPPED") {
    return {
      questionId: question.id,
      attempted: uniqueSelected.length > 0,
      isCorrect: true,
      awardedMarks: question.marks,
    };
  }

  if (question.answerStatus === "UNANSWERED") {
    return {
      questionId: question.id,
      attempted: uniqueSelected.length > 0,
      isCorrect: false,
      awardedMarks: 0,
    };
  }

  if (uniqueSelected.length === 0) {
    return {
      questionId: question.id,
      attempted: false,
      isCorrect: false,
      awardedMarks: 0,
    };
  }

  if (question.questionType === "NUMERIC_ENTRY") {
    const raw = uniqueSelected[0]?.trim();
    const isCorrect = raw ? isNumericAnswerCorrect(raw, question.correctAnswerText, question.acceptedAnswers) : false;
    const neg = Math.abs(question.negativeMarks);
    return {
      questionId: question.id,
      attempted: true,
      isCorrect,
      awardedMarks: isCorrect ? question.marks : neg > 0 ? -neg : 0,
    };
  }

  const valid = new Set(question.correctOptionIds);
  let isCorrect = false;
  if (question.questionType === "MULTIPLE_ANSWER") {
    // GATE MSQ: all correct options and no incorrect option (all-or-nothing).
    const selectedSet = new Set(uniqueSelected);
    const keySets: string[][] = [[...valid]];
    if (Array.isArray(question.acceptedAnswers)) {
      for (const alt of question.acceptedAnswers as unknown[]) {
        if (alt && typeof alt === "object" && Array.isArray((alt as { options?: unknown }).options)) {
          keySets.push(
            ((alt as { options: unknown[] }).options).filter(
              (x): x is string => typeof x === "string",
            ),
          );
        }
      }
    }
    isCorrect = keySets.some(
      (keys) =>
        keys.length === selectedSet.size && keys.every((id) => selectedSet.has(id)),
    );
  } else if (question.answerStatus === "MULTIPLE") {
    isCorrect = uniqueSelected.every((id) => valid.has(id));
  } else {
    isCorrect = uniqueSelected.length === 1 && valid.has(uniqueSelected[0]);
  }

  const neg = Math.abs(question.negativeMarks);
  return {
    questionId: question.id,
    attempted: true,
    isCorrect,
    awardedMarks: isCorrect ? question.marks : neg > 0 ? -neg : 0,
  };
}

/** Grade an entire CBT mock attempt deterministically server-side. */
export function gradeMockAttempt(
  questions: readonly GradableQuestion[],
  responseMap: ReadonlyMap<string, readonly string[]>,
): AttemptGradeSummary {
  let attemptedCount = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let score = 0;
  let maxScore = 0;

  const outcomes: QuestionGradeOutcome[] = questions.map((question) => {
    maxScore += question.marks;
    const selected = responseMap.get(question.id) ?? [];
    const outcome = gradeSingleResponse(question, selected);
    if (outcome.attempted) attemptedCount += 1;
    if (outcome.isCorrect) {
      correctCount += 1;
    } else if (outcome.attempted) {
      incorrectCount += 1;
    }
    score += outcome.awardedMarks;
    return outcome;
  });

  const accuracy =
    attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 1000) / 10 : 0;

  return {
    totalQuestions: questions.length,
    attemptedCount,
    correctCount,
    incorrectCount,
    score: Math.round(score * 100) / 100,
    maxScore,
    accuracy,
    outcomes,
  };
}
