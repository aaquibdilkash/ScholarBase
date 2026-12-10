import { describe, expect, it } from "vitest";

import { JOURNAL_FILTER_SPEC } from "@/lib/list-filters/journal";
import {
  buildFilterHref,
  countActiveFilters,
  hasActiveFilters,
  parseFilterParams,
  parseFilterValues,
  serializeFilterValues,
  toSortOrderByMap,
  toSortWhereMap,
} from "@/lib/list-filters/parse";
import { andWhereClauses, buildFilterWhere } from "@/lib/list-filters/where";
import type { ListSortOption } from "@/lib/list-filters/types";

const spec = JOURNAL_FILTER_SPEC;

describe("parseFilterParams", () => {
  it("keeps declared values, drops unknown keys and values", () => {
    const params = new URLSearchParams(
      "wos=INDEXED&scopus=VERIFIED&evil=1",
    );

    expect(parseFilterParams(spec, params)).toEqual({
      scopus: ["VERIFIED"],
      wos: ["INDEXED"],
    });
  });

  it("dedupes and orders values by the spec, not the URL", () => {
    const params = new URLSearchParams("abdc=C,A_STAR,C");

    expect(parseFilterParams(spec, params).abdc).toEqual(["A_STAR", "C"]);
  });

  it("accepts Next's searchParams record, including repeated keys", () => {
    expect(
      parseFilterParams(spec, {
        q: "genomics",
        tab: "latest",
        abdc: ["C", "A_STAR"],
      }),
    ).toEqual({ abdc: ["A_STAR", "C"] });
  });

  it("treats an empty or unknown-only parameter as no filter", () => {
    expect(parseFilterParams(spec, new URLSearchParams("wos=&x=y"))).toEqual({});
  });
});

describe("parseFilterValues", () => {
  it("accepts the app's array shape and a comma string", () => {
    expect(parseFilterValues(spec, { wos: ["INDEXED"] })).toEqual({
      wos: ["INDEXED"],
    });
    expect(parseFilterValues(spec, { abdc: "A,B" })).toEqual({
      abdc: ["A", "B"],
    });
  });

  it("ignores malformed payloads", () => {
    expect(parseFilterValues(spec, null)).toEqual({});
    expect(parseFilterValues(spec, "wos=SCIE")).toEqual({});
    expect(parseFilterValues(spec, { wos: [1, true] })).toEqual({});
  });
});

describe("hasActiveFilters", () => {
  it("counts any non-empty selection, even an unknown key", () => {
    expect(hasActiveFilters(undefined)).toBe(false);
    expect(hasActiveFilters({})).toBe(false);
    expect(hasActiveFilters({ wos: [] })).toBe(false);
    expect(hasActiveFilters({ wos: ["SCIE"] })).toBe(true);
    expect(hasActiveFilters({ unknown: ["x"] })).toBe(true);
  });
});

describe("buildFilterWhere", () => {
  it("returns an empty fragment when nothing is selected", () => {
    expect(buildFilterWhere(spec, {})).toEqual({});
    expect(buildFilterWhere(spec, { wos: [] })).toEqual({});
  });

  it("maps one filter to its column", () => {
    expect(buildFilterWhere(spec, { wos: ["INDEXED"] })).toEqual({
      wosIndex: { in: ["SCIE", "SSCI", "AHCI", "ESCI"] },
    });
  });

  it("ANDs multiple filters and never trusts an unknown key", () => {
    expect(
      buildFilterWhere(spec, {
        scopus: ["VERIFIED"],
        abdc: ["A_STAR"],
        wosIndex: ["HACK"],
      }),
    ).toEqual({
      AND: [
        { scopusIndexStatus: { in: ["VERIFIED"] } },
        { abdcRanking: { in: ["A_STAR"] } },
      ],
    });
  });
});

describe("serializeFilterValues", () => {
  it("is canonical regardless of selection order", () => {
    expect(
      serializeFilterValues({ wos: ["SCIE", "SSCI"] }),
    ).toBe(serializeFilterValues({ wos: ["SCIE", "SSCI"] }));
    expect(serializeFilterValues({ wos: ["SCIE"], abdc: ["A"] })).toBe(
      "wos:SCIE|abdc:A",
    );
  });
});

describe("countActiveFilters", () => {
  it("counts selected options across fields", () => {
    expect(countActiveFilters({})).toBe(0);
    expect(countActiveFilters({ wos: ["SCIE", "SSCI"], abdc: ["A"] })).toBe(3);
  });
});

describe("buildFilterHref", () => {
  it("preserves unrelated params and writes readable comma values", () => {
    expect(
      buildFilterHref("/journal-finder", "?q=genomics&tab=latest", spec, {
        wos: ["INDEXED"],
      }),
    ).toBe("/journal-finder?q=genomics&tab=latest&wos=INDEXED");
  });

  it("removes a filter parameter when its selection is cleared", () => {
    expect(
      buildFilterHref("/journal-finder", "?q=x&wos=SCIE", spec, {}),
    ).toBe("/journal-finder?q=x");
  });

  it("drops the question mark when nothing remains", () => {
    expect(buildFilterHref("/journal-finder", "?wos=SCIE", spec, {})).toBe(
      "/journal-finder",
    );
  });

  it("writes and removes the sort parameter", () => {
    expect(buildFilterHref("/grants", "?q=x", spec, {}, "deadline")).toBe(
      "/grants?q=x&sort=deadline",
    );
    expect(
      buildFilterHref("/grants", "?q=x&sort=deadline", spec, {}, ""),
    ).toBe("/grants?q=x");
  });

  it("leaves sort untouched when the page has no sort control", () => {
    expect(buildFilterHref("/grants", "?q=x&sort=deadline", spec, {})).toBe(
      "/grants?q=x&sort=deadline",
    );
  });
});

describe("toSortOrderByMap", () => {
  const sorts: ListSortOption[] = [
    { value: "newest", label: "Newest" },
    {
      value: "deadline",
      label: "Deadline",
      orderBy: [{ deadline: "asc" }, { id: "desc" }],
    },
  ];

  it("keeps only options that declare an ordering", () => {
    expect(toSortOrderByMap(sorts)).toEqual({
      deadline: [{ deadline: "asc" }, { id: "desc" }],
    });
  });

  it("returns an empty map when there are no sorts", () => {
    expect(toSortOrderByMap(undefined)).toEqual({});
  });
});

describe("toSortWhereMap", () => {
  const deadlineWhere = () => ({ deadline: { not: null } });
  const sorts: ListSortOption[] = [
    { value: "newest", label: "Newest" },
    {
      value: "deadline",
      label: "Deadline",
      orderBy: [{ deadline: "asc" }, { id: "desc" }],
      where: deadlineWhere,
    },
  ];

  it("keeps only options that declare a where builder", () => {
    expect(toSortWhereMap(sorts)).toEqual({
      deadline: deadlineWhere,
    });
  });

  it("returns an empty map when there are no sorts", () => {
    expect(toSortWhereMap(undefined)).toEqual({});
  });
});

describe("andWhereClauses", () => {
  it("drops empty clauses and preserves a single clause without wrapping", () => {
    expect(andWhereClauses({}, {})).toEqual({});
    expect(andWhereClauses({}, { OR: [{ a: 1 }] })).toEqual({
      OR: [{ a: 1 }],
    });
  });

  it("ANDs multiple clauses so separate OR predicates do not overwrite", () => {
    const search = { OR: [{ title: { contains: "mit" } }] };
    const deadline = { OR: [{ deadline: { gte: new Date("2026-12-10") } }, { deadline: null }] };
    expect(andWhereClauses(search, {}, deadline)).toEqual({
      AND: [search, deadline],
    });
  });
});
