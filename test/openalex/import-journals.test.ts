import { describe, expect, it } from "vitest";

import {
  acceptedSource,
  clampImportLimit,
  normalizeIssn,
} from "@/lib/openalex/import-journals";

describe("OpenAlex journal import helpers", () => {
  it("normalizes and validates ISSNs", () => {
    expect(normalizeIssn("2049-3630")).toBe("20493630");
    expect(normalizeIssn("2049-3631")).toBeNull();
    expect(normalizeIssn("1234-567X")).toBeNull();
  });

  it("clamps scheduled batches to a safe range", () => {
    expect(clampImportLimit(undefined)).toBe(25);
    expect(clampImportLimit(0)).toBe(25);
    expect(clampImportLimit(1.9)).toBe(1);
    expect(clampImportLimit(500)).toBe(100);
  });

  it("accepts only current journal sources with enough works", () => {
    const source = {
      id: "https://openalex.org/S123",
      display_name: "A Journal",
      type: "journal",
      issn_l: "2049-3630",
      works_count: 50,
      last_publication_year: new Date().getUTCFullYear(),
    };

    expect(acceptedSource(source)).toBe(true);
    expect(acceptedSource({ ...source, type: "repository" })).toBe(false);
    expect(acceptedSource({ ...source, works_count: 49 })).toBe(false);
  });
});
