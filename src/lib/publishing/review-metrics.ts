import type { ManuscriptStatus } from "@prisma/client";

export type VenueEditorialMetrics = {
  medianDecisionDays: number | null;
  medianPublishDays: number | null;
  acceptanceRatePercent: number | null;
  decidedCount: number;
};

export type MetricManuscriptSample = {
  status: ManuscriptStatus;
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
  firstDecisionAt?: Date | null;
};

const DECIDED_STATUSES = new Set<ManuscriptStatus>([
  "ACCEPTED_JOURNAL",
  "ACCEPTED_PROCEDINGS",
  "PUBLISHED",
  "REJECTED",
  "DESK_REJECTED",
  "REVISION_REQUIRED",
]);

const ACCEPTED_STATUSES = new Set<ManuscriptStatus>([
  "ACCEPTED_JOURNAL",
  "ACCEPTED_PROCEDINGS",
  "PUBLISHED",
]);

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/**
 * Pure computation of venue editorial turnaround and acceptance rate from
 * historical manuscripts. Requires at least 3 decided manuscripts so tiny
 * inaugural samples never distort public metrics.
 */
export function computeVenueEditorialMetrics(
  samples: readonly MetricManuscriptSample[],
): VenueEditorialMetrics {
  const decisionDays: number[] = [];
  const publishDays: number[] = [];
  let acceptedOrPublished = 0;
  let totalFinalDecisions = 0;

  for (const row of samples) {
    if (!DECIDED_STATUSES.has(row.status)) continue;

    const decisionEnd = row.firstDecisionAt ?? row.updatedAt;
    const decDiff = Math.max(
      1,
      Math.round((decisionEnd.getTime() - row.createdAt.getTime()) / 86_400_000),
    );
    decisionDays.push(decDiff);

    if (row.status === "PUBLISHED" && row.publishedAt) {
      const pubDiff = Math.max(
        1,
        Math.round((row.publishedAt.getTime() - row.createdAt.getTime()) / 86_400_000),
      );
      publishDays.push(pubDiff);
    }

    if (row.status !== "REVISION_REQUIRED") {
      totalFinalDecisions++;
      if (ACCEPTED_STATUSES.has(row.status)) acceptedOrPublished++;
    }
  }

  if (decisionDays.length < 3) {
    return {
      medianDecisionDays: null,
      medianPublishDays: null,
      acceptanceRatePercent: null,
      decidedCount: decisionDays.length,
    };
  }

  return {
    medianDecisionDays: median(decisionDays),
    medianPublishDays: publishDays.length >= 2 ? median(publishDays) : null,
    acceptanceRatePercent:
      totalFinalDecisions >= 3
        ? Math.round((acceptedOrPublished / totalFinalDecisions) * 100)
        : null,
    decidedCount: decisionDays.length,
  };
}
