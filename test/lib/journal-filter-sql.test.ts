import { describe, expect, it } from "vitest";

import { JOURNAL_FILTER_SPEC } from "@/lib/list-filters/journal";
import {
  buildJournalFilterSql,
  JOURNAL_FILTER_SQL_COLUMNS,
} from "@/lib/list-filters/journal-sql";
import type { FilterSpec } from "@/lib/list-filters/types";

/**
 * The abstract matcher builds raw SQL, so these assert both halves of the
 * safety story: declared values become bound parameters, and column
 * identifiers come from the static map (never from the request).
 */
describe("buildJournalFilterSql", () => {
  it("covers every column the spec exposes", () => {
    const spec: FilterSpec = JOURNAL_FILTER_SPEC;
    const specColumns = new Set(
      spec.map((field) => field.column),
    );
    expect([...JOURNAL_FILTER_SQL_COLUMNS].sort()).toEqual(
      [...specColumns].sort(),
    );
  });

  it("returns an empty fragment when nothing is selected", () => {
    expect(buildJournalFilterSql(undefined).sql).toBe("");
    expect(buildJournalFilterSql({}).sql).toBe("");
    expect(buildJournalFilterSql({ wos: [] }).sql).toBe("");
  });

  it("binds selected values as parameters, expanding multi-value options", () => {
    const fragment = buildJournalFilterSql({ wos: ["INDEXED"] });

    expect(fragment.sql).toContain('journal."wosIndex"');
    expect(fragment.sql).toContain("IN (");
    expect(fragment.values).toEqual(["SCIE", "SSCI", "AHCI", "ESCI"]);
  });

  it("filters by open access, expanding the shared tier", () => {
    const fragment = buildJournalFilterSql({ oa: ["OPEN"] });

    expect(fragment.sql).toContain('journal."openAccess"');
    expect(fragment.values).toEqual(["GOLD", "HYBRID", "DIAMOND"]);
  });

  it("filters by JCR quartile", () => {
    const fragment = buildJournalFilterSql({ jcr: ["Q2"] });

    expect(fragment.sql).toContain('journal."jcrQuartile"');
    expect(fragment.values).toEqual(["Q2"]);
  });

  it("ANDs multiple filters", () => {
    const fragment = buildJournalFilterSql({
      scopus: ["VERIFIED"],
      abdc: ["A"],
    });

    expect(fragment.sql).toContain('journal."scopusIndexStatus"');
    expect(fragment.sql).toContain('journal."abdcRanking"');
    expect(fragment.sql).toContain(" AND ");
    expect(fragment.values).toEqual(["VERIFIED", "A"]);
  });

  it("translates Prisma enum names to their stored SQL values", () => {
    const fragment = buildJournalFilterSql({ abdc: ["A_STAR", "B"] });

    expect(fragment.values).toEqual(["A*", "B"]);
  });

  it("drops unknown keys and values instead of putting them in SQL", () => {
    const fragment = buildJournalFilterSql({
      wos: ["INDEXED", "DROP TABLE Journal"],
      evil: ["1"],
    });

    expect(fragment.values).toEqual(["SCIE", "SSCI", "AHCI", "ESCI"]);
    expect(fragment.sql).not.toContain("DROP TABLE");
    expect(fragment.sql).not.toContain("evil");
  });
});
