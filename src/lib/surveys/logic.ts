import type { SkipRule } from "@/types/survey";

/**
 * Shared survey evaluation logic. Imported by BOTH the client response form
 * (rendering-time visibility) and the server action (submit-time validation)
 * so the two implementations can never drift apart.
 */

export const SKIP_OPERATORS = ["equals", "not_equals", "includes"] as const;

export function parseSkipLogic(raw: unknown): SkipRule[] {
  if (!Array.isArray(raw)) return [];
  const rules: SkipRule[] = [];
  for (const item of raw) {
    if (
      item &&
      typeof item === "object" &&
      SKIP_OPERATORS.includes((item as SkipRule).operator) &&
      typeof (item as SkipRule).value === "string" &&
      Number.isInteger((item as SkipRule).skipToOrder)
    ) {
      const candidate = item as SkipRule;
      rules.push({
        operator: candidate.operator,
        value: candidate.value,
        skipToOrder: candidate.skipToOrder,
        ...(candidate.action === "disqualify" ? { action: "disqualify" as const } : {}),
      });
    }
  }
  return rules;
}

/** Parse persisted JSON column labels into a clean string array (client-safe). */
export function parseColumnLabels(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((x): x is string => typeof x === "string");
}

/** Evaluate a single skip rule against a stored answer value. */
export function ruleMatches(rule: SkipRule, answerValue: unknown): boolean {
  // Answers are stored either as a plain string or a JSON array (checkboxes).
  let values: string[];
  if (Array.isArray(answerValue)) {
    values = answerValue.map(String);
  } else if (typeof answerValue === "string") {
    try {
      const parsed = JSON.parse(answerValue);
      values = Array.isArray(parsed) ? parsed.map(String) : [answerValue];
    } catch {
      values = [answerValue];
    }
  } else {
    return false;
  }

  switch (rule.operator) {
    case "equals":
      return values.includes(rule.value);
    case "not_equals":
      return !values.includes(rule.value);
    case "includes":
      return values.some((v) => v.includes(rule.value));
  }
}

/**
 * Compute the set of question ids hidden by skip logic.
 * A rule lives on its trigger question; when it matches, every question
 * whose order is strictly between the trigger and rule.skipToOrder is
 * skipped (analyst-facing value: "not applicable", never "missing").
 */
export function computeSkippedQuestionIds(
  questions: Array<{ id: string; order: number; skipLogic?: unknown }>,
  getAnswerValue: (questionId: string) => unknown,
): Set<string> {
  const skipped = new Set<string>();
  for (const question of questions) {
    for (const rule of parseSkipLogic(question.skipLogic)) {
      if (rule.action === "disqualify") continue;
      if (ruleMatches(rule, getAnswerValue(question.id))) {
        for (const other of questions) {
          if (
            other.order > question.order &&
            other.order < rule.skipToOrder
          ) {
            skipped.add(other.id);
          }
        }
      }
    }
  }
  return skipped;
}

/**
 * Check whether any question's `action: "disqualify"` rule matches the current
 * answers. Returns the triggering question id when screened out.
 */
export function evaluateScreenOut(
  questions: Array<{ id: string; order: number; skipLogic?: unknown }>,
  getAnswerValue: (questionId: string) => unknown,
): { screenedOut: boolean; reasonQuestionId?: string } {
  for (const question of questions.toSorted((a, b) => a.order - b.order)) {
    for (const rule of parseSkipLogic(question.skipLogic)) {
      if (rule.action !== "disqualify") continue;
      if (ruleMatches(rule, getAnswerValue(question.id))) {
        return { screenedOut: true, reasonQuestionId: question.id };
      }
    }
  }
  return { screenedOut: false };
}

/**
 * Interpolate answer piping tokens like `{{Q1}}` or `{{q2}}` inside a question
 * title using 1-indexed question numbers (`order + 1`). Unanswered tokens
 * render as `___` so the respondent always sees a clean placeholder.
 */
export function interpolatePiping(
  text: string,
  questions: Array<{ id: string; order: number; options?: Array<{ value: string; label: string }> }>,
  getAnswerValue: (questionId: string) => unknown,
): string {
  if (!text.includes("{{")) return text;
  const byNumber = new Map(questions.map((q) => [q.order + 1, q]));
  return text.replace(/\{\{\s*[Qq](\d+)\s*\}\}/g, (_, numStr: string) => {
    const q = byNumber.get(Number(numStr));
    if (!q) return "___";
    const raw = getAnswerValue(q.id);
    if (raw === undefined || raw === null || raw === "") return "___";
    const optionLabels = q.options
      ? new Map(q.options.map((o) => [o.value, o.label]))
      : null;
    if (Array.isArray(raw)) {
      const labels = raw
        .map((v) => optionLabels?.get(String(v)) ?? String(v))
        .filter(Boolean);
      return labels.length > 0 ? labels.join(", ") : "___";
    }
    const str = String(raw);
    return optionLabels?.get(str) ?? (str || "___");
  });
}

/**
 * For A/B vignette experiments: given blocks with optional `randomizerGroup`,
 * deterministically assign ONE block per group using `seed`. Returns the set of
 * excluded block ids and a human-readable condition label string for logging.
 */
export function assignRandomizerGroups(
  blocks: Array<{ id: string; title: string; order: number; randomizerGroup?: string | null }>,
  seed: number,
): { excludedBlockIds: Set<string>; assignedCondition: string | null } {
  const groups = new Map<string, Array<{ id: string; title: string; order: number }>>();
  for (const block of blocks) {
    const key = block.randomizerGroup?.trim();
    if (!key) continue;
    const list = groups.get(key);
    if (list) list.push(block);
    else groups.set(key, [block]);
  }

  const excludedBlockIds = new Set<string>();
  const assignedLabels: string[] = [];

  for (const [groupKey, groupBlocks] of groups.entries()) {
    if (groupBlocks.length < 2) continue;
    const sorted = groupBlocks.toSorted((a, b) => a.order - b.order);
    const pickIdx = ((seed ^ hashString(groupKey)) >>> 0) % sorted.length;
    const chosen = sorted[pickIdx];
    assignedLabels.push(`${groupKey}:${chosen.title}`);
    for (let i = 0; i < sorted.length; i++) {
      if (i !== pickIdx) excludedBlockIds.add(sorted[i].id);
    }
  }

  return {
    excludedBlockIds,
    assignedCondition: assignedLabels.length > 0 ? assignedLabels.join(" | ") : null,
  };
}

/**
 * Extract safe URL query parameters for panel integration (Prolific,
 * CloudResearch, MTurk, SONA, or custom academic IDs).
 */
export const ALLOWED_PANEL_PARAMS = [
  "PROLIFIC_PID",
  "STUDY_ID",
  "SESSION_ID",
  "workerId",
  "assignmentId",
  "hitId",
  "id",
  "sona_id",
  "utm_source",
  "utm_campaign",
] as const;

export function extractPanelParams(searchParams: URLSearchParams): Record<string, string> {
  const meta: Record<string, string> = {};
  for (const key of ALLOWED_PANEL_PARAMS) {
    const val = searchParams.get(key)?.trim();
    if (val) meta[key] = val.slice(0, 128);
  }
  return meta;
}

/** Deterministic PRNG (mulberry32) + Fisher-Yates shuffle. The seed is stored
 * on the response so the exact option order a respondent saw is
 * reconstructible at analysis time.
 */
export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededShuffle<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let a = seed >>> 0;
  const next = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
