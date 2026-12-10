/**
 * One vocabulary for the Exams module.
 *
 * `postType` covers the full exam lifecycle in one dropdown and one filter
 * chip. Keeping labels, deadline rules, link copy, and activity nouns here
 * keeps the form, cards, detail page, Server Actions, and profile activity feed
 * in lockstep.
 */

export const EXAM_POST_TYPES = [
  "EXAM_NOTIFICATION",
  "CORRECTION_WINDOW",
  "EXAM_SCHEDULE",
  "CITY_INTIMATION",
  "ADMIT_CARD",
  "ANSWER_KEY",
  "RESULT_NOTIFICATION",
  "CUTOFF",
  "COUNSELLING",
  "OTHER",
] as const;
export type ExamPostTypeValue = (typeof EXAM_POST_TYPES)[number];

export type ExamDeadlineMode = "required" | "optional" | "none";

export type ExamPostTypeMeta = {
  label: string;
  deadlineMode: ExamDeadlineMode;
  deadlineFieldLabel?: string;
  deadlineDisplayPrefix?: string;
  actionLabel: string;
  actionFieldLabel: string;
  actionPlaceholder: string;
  leadsWithNotification: boolean;
  activityNoun: string;
};

export const EXAM_POST_TYPE_CONFIG: Record<
  ExamPostTypeValue,
  ExamPostTypeMeta
> = {
  EXAM_NOTIFICATION: {
    label: "Exam Notification",
    deadlineMode: "required",
    deadlineFieldLabel: "Last Date to Apply",
    deadlineDisplayPrefix: "Apply by",
    actionLabel: "Apply / check details",
    actionFieldLabel: "Apply / Check Details URL",
    actionPlaceholder: "https://nta.ac.in/apply",
    leadsWithNotification: true,
    activityNoun: "exam notification",
  },
  CORRECTION_WINDOW: {
    label: "Correction Window",
    deadlineMode: "optional",
    deadlineFieldLabel: "Last Date for Correction",
    deadlineDisplayPrefix: "Correct by",
    actionLabel: "Make correction / details",
    actionFieldLabel: "Correction Portal URL",
    actionPlaceholder: "https://nta.ac.in/correction",
    leadsWithNotification: true,
    activityNoun: "correction window notice",
  },
  EXAM_SCHEDULE: {
    label: "Exam Schedule",
    deadlineMode: "optional",
    deadlineFieldLabel: "Exam Date",
    deadlineDisplayPrefix: "Exam date",
    actionLabel: "View schedule",
    actionFieldLabel: "Schedule / Portal URL",
    actionPlaceholder: "https://nta.ac.in/schedule",
    leadsWithNotification: true,
    activityNoun: "exam schedule",
  },
  CITY_INTIMATION: {
    label: "City Intimation",
    deadlineMode: "none",
    actionLabel: "Check exam city",
    actionFieldLabel: "City Intimation URL",
    actionPlaceholder: "https://nta.ac.in/city-intimation",
    leadsWithNotification: false,
    activityNoun: "city intimation notice",
  },
  ADMIT_CARD: {
    label: "Admit Card",
    deadlineMode: "optional",
    deadlineFieldLabel: "Exam / Download Till Date",
    deadlineDisplayPrefix: "Valid till",
    actionLabel: "Download admit card",
    actionFieldLabel: "Admit Card Download URL",
    actionPlaceholder: "https://nta.ac.in/admit-card",
    leadsWithNotification: false,
    activityNoun: "admit card notice",
  },
  ANSWER_KEY: {
    label: "Answer Key",
    deadlineMode: "optional",
    deadlineFieldLabel: "Challenge Deadline",
    deadlineDisplayPrefix: "Challenge by",
    actionLabel: "Check answer key",
    actionFieldLabel: "Answer Key / Challenge URL",
    actionPlaceholder: "https://nta.ac.in/answer-key",
    leadsWithNotification: false,
    activityNoun: "answer key notice",
  },
  RESULT_NOTIFICATION: {
    label: "Result Notification",
    deadlineMode: "none",
    actionLabel: "Check result",
    actionFieldLabel: "Result / Outcome URL",
    actionPlaceholder: "https://ntaresults.nic.in/...",
    leadsWithNotification: false,
    activityNoun: "result notification",
  },
  CUTOFF: {
    label: "Cut-off",
    deadlineMode: "none",
    actionLabel: "View cut-off",
    actionFieldLabel: "Cut-off Portal URL",
    actionPlaceholder: "https://nta.ac.in/cutoff",
    leadsWithNotification: false,
    activityNoun: "cut-off notice",
  },
  COUNSELLING: {
    label: "Counselling",
    deadlineMode: "optional",
    deadlineFieldLabel: "Last Date to Register",
    deadlineDisplayPrefix: "Register by",
    actionLabel: "Register / check details",
    actionFieldLabel: "Counselling Portal URL",
    actionPlaceholder: "https://mcc.nic.in/...",
    leadsWithNotification: true,
    activityNoun: "counselling notice",
  },
  OTHER: {
    label: "Other Notice",
    deadlineMode: "optional",
    deadlineFieldLabel: "Important / Closing Date",
    deadlineDisplayPrefix: "Last date",
    actionLabel: "Check details",
    actionFieldLabel: "Details / Portal URL",
    actionPlaceholder: "https://nta.ac.in/notice",
    leadsWithNotification: true,
    activityNoun: "exam notice",
  },
};

export const EXAM_POST_TYPE_OPTIONS: ReadonlyArray<{
  value: ExamPostTypeValue;
  label: string;
}> = EXAM_POST_TYPES.map((value) => ({
  value,
  label: EXAM_POST_TYPE_CONFIG[value].label,
}));

/** Returns the canonical post type, or `null` for a missing/unknown value. */
export function parseExamPostType(
  value: string | null | undefined,
): ExamPostTypeValue | null {
  const normalized = value?.trim().toUpperCase();
  return EXAM_POST_TYPES.includes(normalized as ExamPostTypeValue)
    ? (normalized as ExamPostTypeValue)
    : null;
}

/** Config lookup with a safe fallback for legacy/unknown inputs. */
export function getExamPostTypeMeta(
  postType: string | null | undefined,
): ExamPostTypeMeta {
  const parsed = parseExamPostType(postType);
  return parsed
    ? EXAM_POST_TYPE_CONFIG[parsed]
    : EXAM_POST_TYPE_CONFIG.RESULT_NOTIFICATION;
}

export function examBadgeLabel(postType: string | null | undefined): string {
  return getExamPostTypeMeta(postType).label;
}

export function examDeadlinePrefix(
  postType: string | null | undefined,
): string {
  return getExamPostTypeMeta(postType).deadlineDisplayPrefix ?? "Last date";
}

export function examActivityLabel(
  postType: string | null | undefined,
): string {
  return getExamPostTypeMeta(postType).activityNoun;
}

export type ExamLinkAction = {
  href: string;
  label: string;
};

/**
 * The two outbound actions on an exam card/detail page, ordered by post type.
 * A missing link is omitted rather than rendered as a dead button.
 */
export function examLinkActions(
  postType: string | null | undefined,
  links: {
    notificationLink?: string | null;
    checkOrApplyLink?: string | null;
  },
): { primary: ExamLinkAction | null; secondary: ExamLinkAction | null } {
  const meta = getExamPostTypeMeta(postType);
  const notification = links.notificationLink
    ? {
        href: links.notificationLink,
        label: "View official notification",
      }
    : null;
  const checkOrApply = links.checkOrApplyLink
    ? {
        href: links.checkOrApplyLink,
        label: meta.actionLabel,
      }
    : null;

  const primary = meta.leadsWithNotification
    ? (notification ?? checkOrApply)
    : (checkOrApply ?? notification);
  const secondary = primary === notification ? checkOrApply : notification;

  return { primary, secondary };
}
