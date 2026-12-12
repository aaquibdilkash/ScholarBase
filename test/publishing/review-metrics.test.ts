import { describe, expect, it } from "vitest";

import { findBlindFilenameLeaks } from "@/lib/publishing/anonymity-check";
import { computeVenueEditorialMetrics } from "@/lib/publishing/review-metrics";

describe("computeVenueEditorialMetrics", () => {
  it("withholds metrics until at least 3 manuscripts have decisions", () => {
    const result = computeVenueEditorialMetrics([
      {
        status: "ACCEPTED_JOURNAL",
        createdAt: new Date("2026-11-01T00:00:00Z"),
        updatedAt: new Date("2026-11-10T00:00:00Z"),
        publishedAt: null,
      },
    ]);
    expect(result.medianDecisionDays).toBeNull();
    expect(result.acceptanceRatePercent).toBeNull();
  });

  it("computes median turnaround days and acceptance rate cleanly", () => {
    const result = computeVenueEditorialMetrics([
      {
        status: "PUBLISHED",
        createdAt: new Date("2026-11-01T00:00:00Z"),
        updatedAt: new Date("2026-11-11T00:00:00Z"),
        publishedAt: new Date("2026-11-21T00:00:00Z"),
      },
      {
        status: "REJECTED",
        createdAt: new Date("2026-11-01T00:00:00Z"),
        updatedAt: new Date("2026-11-05T00:00:00Z"),
        publishedAt: null,
      },
      {
        status: "PUBLISHED",
        createdAt: new Date("2026-11-01T00:00:00Z"),
        updatedAt: new Date("2026-11-07T00:00:00Z"),
        publishedAt: new Date("2026-11-15T00:00:00Z"),
      },
    ]);
    expect(result.medianDecisionDays).toBe(6);
    expect(result.medianPublishDays).toBe(17);
    expect(result.acceptanceRatePercent).toBe(67);
  });
});

describe("findBlindFilenameLeaks", () => {
  it("flags PDF filenames containing an author's name", () => {
    expect(
      findBlindFilenameLeaks(
        ["Aaquib_Dilkash_Draft_v2.pdf", "anonymous_submission.pdf"],
        ["Aaquib Dilkash"],
      ),
    ).toEqual(["Aaquib_Dilkash_Draft_v2.pdf"]);
  });
});
