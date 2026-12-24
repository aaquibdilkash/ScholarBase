import type { Question, SurveyMatrixMode } from "@/types/survey";

/**
 * Reusable peer-reviewed academic scale library for 1-click import inside
 * SurveyForm. Each preset inserts a clean, ready-to-score Matrix / Likert
 * or choice block so students can launch validated instruments in seconds.
 */
export interface ValidatedScalePreset {
  id: string;
  name: string;
  shortName: string;
  citation: string;
  description: string;
  blockTitle: string;
  questions: Array<{
    type: string;
    title: string;
    required: boolean;
    minValue?: number;
    maxValue?: number;
    columnLabels?: string[];
    matrixMode?: SurveyMatrixMode;
    options: Array<{ value: string; label: string; order: number }>;
  }>;
}

const AGREE_5 = [
  "Strongly Disagree",
  "Disagree",
  "Neutral",
  "Agree",
  "Strongly Agree",
];

const FREQ_5 = [
  "Never",
  "Almost Never",
  "Sometimes",
  "Fairly Often",
  "Very Often",
];

export const VALIDATED_SCALES: ValidatedScalePreset[] = [
  {
    id: "sus-10",
    name: "System Usability Scale (SUS-10)",
    shortName: "SUS-10",
    citation: "Brooke, J. (1996)",
    description: "10-item industry standard for measuring perceived usability (even items reverse-scored).",
    blockTitle: "System Usability Scale (SUS)",
    questions: [
      {
        type: "MATRIX_LIKERT",
        title: "Please rate your agreement with each statement about the system. (Items 2, 4, 6, 8, 10 are reverse-scored.)",
        required: true,
        matrixMode: "SINGLE",
        columnLabels: AGREE_5,
        options: [
          "I think that I would like to use this system frequently.",
          "I found the system unnecessarily complex.",
          "I thought the system was easy to use.",
          "I think that I would need the support of a technical person to be able to use this system.",
          "I found the various functions in this system were well integrated.",
          "I thought there was too much inconsistency in this system.",
          "I would imagine that most people would learn to use this system very quickly.",
          "I found the system very cumbersome to use.",
          "I felt very confident using the system.",
          "I needed to learn a lot of things before I could get going with this system.",
        ].map((label, order) => ({ value: `sus_${order + 1}`, label, order })),
      },
    ],
  },
  {
    id: "pss-4",
    name: "Perceived Stress Scale (PSS-4)",
    shortName: "PSS-4",
    citation: "Cohen, Kamarck, & Mermelstein (1983)",
    description: "4-item brief measure of perceived stress over the last month (items 2 & 3 reverse-scored).",
    blockTitle: "Perceived Stress Scale (PSS-4)",
    questions: [
      {
        type: "MATRIX_LIKERT",
        title: "In the last month, how often have you felt the following? (Items 2 & 3 are reverse-scored.)",
        required: true,
        matrixMode: "SINGLE",
        columnLabels: FREQ_5,
        options: [
          "Unable to control the important things in your life?",
          "Confident about your ability to handle your personal problems?",
          "That things were going your way?",
          "Difficulties were piling up so high that you could not overcome them?",
        ].map((label, order) => ({ value: `pss_${order + 1}`, label, order })),
      },
    ],
  },
  {
    id: "tam-4",
    name: "Technology Acceptance Model (TAM Core)",
    shortName: "TAM",
    citation: "Davis, F. D. (1989)",
    description: "Perceived Usefulness and Perceived Ease of Use items for adoption studies.",
    blockTitle: "Technology Acceptance (TAM)",
    questions: [
      {
        type: "MATRIX_LIKERT",
        title: "Please indicate how strongly you agree or disagree with the following statements.",
        required: true,
        matrixMode: "SINGLE",
        columnLabels: AGREE_5,
        options: [
          "Using this tool improves my performance.",
          "Using this tool increases my productivity.",
          "I find this tool easy to learn and use.",
          "My interaction with this tool is clear and understandable.",
        ].map((label, order) => ({ value: `tam_${order + 1}`, label, order })),
      },
    ],
  },
  {
    id: "bfi-10",
    name: "Big Five Inventory Short Form (BFI-10)",
    shortName: "BFI-10",
    citation: "Rammstedt & John (2007)",
    description: "Ultra-short 10-item personality inventory (2 items per Big Five trait).",
    blockTitle: "Personality Inventory (BFI-10)",
    questions: [
      {
        type: "MATRIX_LIKERT",
        title: "I see myself as someone who... (Items 1, 3, 4, 5, 7 are reverse-scored.)",
        required: true,
        matrixMode: "SINGLE",
        columnLabels: AGREE_5,
        options: [
          "is reserved.",
          "is generally trusting.",
          "tends to be lazy.",
          "is relaxed, handles stress well.",
          "has few artistic interests.",
          "is outgoing, sociable.",
          "tends to find fault with others.",
          "does a thorough job.",
          "gets nervous easily.",
          "has an active imagination.",
        ].map((label, order) => ({ value: `bfi_${order + 1}`, label, order })),
      },
    ],
  },
  {
    id: "finlit-3",
    name: "Lusardi–Mitchell Financial Literacy (Big Three)",
    shortName: "FinLit-3",
    citation: "Lusardi & Mitchell (2011)",
    description: "The classic 3-question benchmark for compound interest, inflation, and diversification.",
    blockTitle: "Financial Literacy (Big Three)",
    questions: [
      {
        type: "MULTIPLE_CHOICE",
        title: "Suppose you had $100 in a savings account and the interest rate was 2% per year. After 5 years, how much do you think you would have if you left the money to grow?",
        required: true,
        options: [
          { value: "more_102", label: "More than $102", order: 0 },
          { value: "exact_102", label: "Exactly $102", order: 1 },
          { value: "less_102", label: "Less than $102", order: 2 },
          { value: "dk", label: "Do not know / Prefer not to say", order: 3 },
        ],
      },
      {
        type: "MULTIPLE_CHOICE",
        title: "Imagine the interest rate on your savings account was 1% per year and inflation was 2% per year. After 1 year, how much would you be able to buy with the money in this account?",
        required: true,
        options: [
          { value: "more", label: "More than today", order: 0 },
          { value: "same", label: "Exactly the same", order: 1 },
          { value: "less", label: "Less than today", order: 2 },
          { value: "dk", label: "Do not know / Prefer not to say", order: 3 },
        ],
      },
      {
        type: "MULTIPLE_CHOICE",
        title: "True or false: Buying a single company's stock usually provides a safer return than a stock mutual fund.",
        required: true,
        options: [
          { value: "true", label: "True", order: 0 },
          { value: "false", label: "False", order: 1 },
          { value: "dk", label: "Do not know / Prefer not to say", order: 2 },
        ],
      },
    ],
  },
];

export function instantiateScalePreset(
  preset: ValidatedScalePreset,
  blockId: string,
  startOrder: number,
  makeId: () => string,
): Question[] {
  return preset.questions.map((q, idx) => ({
    id: makeId(),
    type: q.type,
    title: q.title,
    required: q.required,
    order: startOrder + idx,
    minValue: q.minValue ?? null,
    maxValue: q.maxValue ?? null,
    shuffleOptions: false,
    skipLogic: null,
    columnLabels: q.columnLabels ?? null,
    matrixMode: q.matrixMode ?? "SINGLE",
    blockId,
    options: q.options.map((o) => ({ ...o })),
  }));
}
