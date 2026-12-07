import { describe, expect, it } from "vitest";

import { formatDate, formatDateTime } from "@/utils/date";

describe("date formatting", () => {
  it("formats the calendar date in UTC", () => {
    expect(formatDate(new Date("2026-12-07T23:30:00Z"))).toBe("Dec 7, 2026");
  });

  it("formats date and time in UTC", () => {
    expect(formatDateTime(new Date("2026-12-07T18:33:00Z"))).toBe("Dec 7, 2026, 18:33 UTC");
  });

  it("pads the time and crosses the UTC day boundary", () => {
    expect(formatDateTime("2026-01-01T00:05:00Z")).toBe("Jan 1, 2026, 00:05 UTC");
    expect(formatDateTime("2026-12-31T23:59:59Z")).toBe("Dec 31, 2026, 23:59 UTC");
  });

  it("returns an empty string for missing or invalid values", () => {
    expect(formatDateTime(null)).toBe("");
    expect(formatDateTime(undefined)).toBe("");
    expect(formatDateTime("not a date")).toBe("");
  });
});
