/**
 * Pure descriptive statistics, reliability (Cronbach's alpha), speeder
 * detection, and APA 7th Methods paragraph generator for survey results.
 * Dependency-free so both client components and unit tests can import directly.
 */

export interface NumericStats {
  n: number;
  mean: number;
  median: number;
  sd: number;
  min: number;
  max: number;
}

export function roundTo(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Compute sample descriptive statistics (sample SD, n-1 denominator).
 * Returns null when there are no valid finite numeric values.
 */
export function computeNumericStats(values: number[]): NumericStats | null {
  const nums = values.filter((v) => typeof v === "number" && Number.isFinite(v));
  const n = nums.length;
  if (n === 0) return null;

  const sorted = nums.toSorted((a, b) => a - b);
  const sum = nums.reduce((acc, v) => acc + v, 0);
  const mean = sum / n;
  const mid = Math.floor(n / 2);
  const median = n % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const variance =
    n > 1 ? nums.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1) : 0;

  return {
    n,
    mean: roundTo(mean, 2),
    median: roundTo(median, 2),
    sd: roundTo(Math.sqrt(variance), 2),
    min: sorted[0],
    max: sorted[n - 1],
  };
}

/**
 * Extract finite numeric values from raw answer payloads for RATING,
 * LINEAR_SCALE, LIKERT_SCALE, NUMBER, and SLIDER questions.
 */
export function extractNumericAnswers(answers: Array<{ value: unknown }>): number[] {
  const result: number[] = [];
  for (const answer of answers) {
    if (typeof answer.value === "number" && Number.isFinite(answer.value)) {
      result.push(answer.value);
    } else if (typeof answer.value === "string") {
      const trimmed = answer.value.trim();
      if (!trimmed) continue;
      const parsed = Number(trimmed);
      if (Number.isFinite(parsed)) result.push(parsed);
    }
  }
  return result;
}

function sampleVariance(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  return values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1);
}

/**
 * Standard Cronbach's alpha for a single-choice MATRIX_LIKERT question.
 * `rows` is an array of complete respondent score vectors (one numeric score
 * per matrix item/row). Requires at least 2 items and 2 complete responses.
 */
export function computeCronbachAlpha(rows: number[][]): number | null {
  if (rows.length < 2) return null;
  const k = rows[0].length;
  if (k < 2) return null;

  const complete = rows.filter(
    (row) =>
      row.length === k &&
      row.every((v) => typeof v === "number" && Number.isFinite(v)),
  );
  if (complete.length < 2) return null;

  const itemVariances = Array.from({ length: k }, (_, itemIndex) =>
    sampleVariance(complete.map((row) => row[itemIndex])),
  );
  const sumItemVariances = itemVariances.reduce((a, b) => a + b, 0);
  const totalScores = complete.map((row) => row.reduce((a, b) => a + b, 0));
  const totalVariance = sampleVariance(totalScores);

  if (totalVariance === 0) return null;
  const alpha = (k / (k - 1)) * (1 - sumItemVariances / totalVariance);
  if (!Number.isFinite(alpha)) return null;
  return roundTo(alpha, 3);
}

/**
 * Compute median completion duration in seconds and flag speeders whose
 * completion time is below 1/3 of the median (minimum floor of 5 seconds).
 */
export function computeSpeederSet(
  responses: Array<{ id: string; durationSeconds: number | null }>,
): { medianSeconds: number | null; speederIds: Set<string> } {
  const valid = responses
    .map((r) => r.durationSeconds)
    .filter((d): d is number => typeof d === "number" && Number.isFinite(d) && d >= 0)
    .toSorted((a, b) => a - b);

  if (valid.length < 3) {
    return { medianSeconds: valid.length > 0 ? valid[Math.floor(valid.length / 2)] : null, speederIds: new Set() };
  }

  const mid = Math.floor(valid.length / 2);
  const median =
    valid.length % 2 === 0 ? (valid[mid - 1] + valid[mid]) / 2 : valid[mid];
  const threshold = Math.max(5, median / 3);

  const speederIds = new Set<string>();
  for (const r of responses) {
    if (
      typeof r.durationSeconds === "number" &&
      Number.isFinite(r.durationSeconds) &&
      r.durationSeconds < threshold
    ) {
      speederIds.add(r.id);
    }
  }

  return { medianSeconds: roundTo(median, 1), speederIds };
}

/**
 * Generate a ready-to-paste APA 7th style Methods & Ethics paragraph from
 * live survey metadata and summary counts.
 */
export function generateApaMethodsParagraph(input: {
  title: string;
  totalResponses: number;
  institutionName?: string | null;
  irbProtocolId?: string | null;
  consentRequired?: boolean;
  medianSeconds?: number | null;
  speederCount?: number;
  failedAttentionCount?: number;
  screenedOutCount?: number;
  dateRange?: string | null;
}): string {
  const parts: string[] = [];
  const orgPhrase = input.institutionName
    ? ` hosted by ${input.institutionName}`
    : "";
  const datePhrase = input.dateRange ? ` between ${input.dateRange}` : "";

  parts.push(
    `Data for "${input.title}" were collected online via ScholarBase (https://scholarbase.app)${orgPhrase}${datePhrase}.`,
  );

  if (input.consentRequired || input.irbProtocolId) {
    const irb = input.irbProtocolId ? ` (IRB Protocol #${input.irbProtocolId})` : "";
    const consent = input.consentRequired
      ? "All participants provided electronic informed consent prior to beginning the survey."
      : "";
    parts.push(`Ethics approval was obtained${irb}. ${consent}`.trim());
  }

  parts.push(
    `A total of N = ${input.totalResponses} response${input.totalResponses === 1 ? "" : "s"} ${input.totalResponses === 1 ? "was" : "were"} recorded.`,
  );

  const exclusions: string[] = [];
  if (input.screenedOutCount && input.screenedOutCount > 0) {
    exclusions.push(`${input.screenedOutCount} ineligible via screening logic`);
  }
  if (input.failedAttentionCount && input.failedAttentionCount > 0) {
    exclusions.push(`${input.failedAttentionCount} failing embedded attention check(s)`);
  }
  if (input.speederCount && input.speederCount > 0) {
    exclusions.push(
      `${input.speederCount} flagged as speeders (< 1/3 of median duration)`,
    );
  }
  if (exclusions.length > 0) {
    parts.push(
      `Data-quality screening identified ${exclusions.join(", ")}.`,
    );
  }

  if (input.medianSeconds !== null && input.medianSeconds !== undefined) {
    const mins = roundTo(input.medianSeconds / 60, 1);
    parts.push(`Median completion time was ${mins} minutes (${input.medianSeconds}s).`);
  }

  return parts.join(" ");
}
