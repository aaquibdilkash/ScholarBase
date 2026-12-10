import { describe, expect, it } from "vitest";

import {
  ACADEMIC_POSITION_FILTERS,
  ACADEMIC_POSITION_SORTS,
  ADMISSION_FILTERS,
  ADMISSION_SORTS,
  CALL_FOR_PAPER_FILTERS,
  CALL_FOR_PAPER_SORTS,
  openDeadlineWhere,
  RESEARCH_GRANT_FILTERS,
  RESEARCH_GRANT_SORTS,
  RESULT_FILTERS,
  RESULT_SORTS,
} from "@/lib/list-filters/modules";
import { toSortOrderByMap, toSortWhereMap } from "@/lib/list-filters/parse";
import type { FilterSpec, ListSortOption } from "@/lib/list-filters/types";

/**
 * Contract for the opportunity list controls.
 *
 * Orderings are cursor-paginated, so every `orderBy` must be deterministic:
 * the `id` tiebreaker at the end is what stops a page boundary from skipping a
 * row with a tied deadline. `newest` is always first because the client omits
 * the default from the URL.
 */
const MODULES: ReadonlyArray<{
  name: string;
  filters: FilterSpec;
  sorts: readonly ListSortOption[];
}> = [
  { name: "ADMISSION", filters: ADMISSION_FILTERS, sorts: ADMISSION_SORTS },
  {
    name: "ACADEMIC_POSITION",
    filters: ACADEMIC_POSITION_FILTERS,
    sorts: ACADEMIC_POSITION_SORTS,
  },
  {
    name: "CALL_FOR_PAPER",
    filters: CALL_FOR_PAPER_FILTERS,
    sorts: CALL_FOR_PAPER_SORTS,
  },
  { name: "RESULT", filters: RESULT_FILTERS, sorts: RESULT_SORTS },
  {
    name: "RESEARCH_GRANT",
    filters: RESEARCH_GRANT_FILTERS,
    sorts: RESEARCH_GRANT_SORTS,
  },
];

describe.each(MODULES)("$name list controls", ({ filters, sorts }) => {
  it("offers newest first with unique sort values", () => {
    expect(sorts[0]?.value).toBe("newest");
    expect(new Set(sorts.map((sort) => sort.value)).size).toBe(sorts.length);
  });

  it("ends every ordering with the unique id tiebreaker", () => {
    for (const sort of sorts) {
      if (!sort.orderBy) continue;
      const order = Array.isArray(sort.orderBy)
        ? sort.orderBy
        : [sort.orderBy];
      expect(order.at(-1), sort.value).toEqual({ id: "desc" });
    }
  });

  it("builds an orderBy map for exactly the sorts that declare one", () => {
    expect(Object.keys(toSortOrderByMap(sorts))).toEqual(
      sorts.filter((sort) => sort.orderBy).map((sort) => sort.value),
    );
  });

  it("builds a where map for deadline sorts so closed opportunities are excluded", () => {
    const whereMap = toSortWhereMap(sorts);
    expect(Object.keys(whereMap)).toEqual(["deadline"]);
    expect(
      sorts.filter((sort) => sort.value !== "deadline" && sort.where),
    ).toEqual([]);
  });

  it("declares unique filter keys with at least one option", () => {
    expect(new Set(filters.map((field) => field.key)).size).toBe(
      filters.length,
    );
    for (const field of filters) {
      expect(field.options.length).toBeGreaterThan(0);
      expect(field.column).toBeTruthy();
    }
  });
});

describe("openDeadlineWhere", () => {
  it("uses the start of the current UTC day so same-day deadlines stay open", () => {
    const now = new Date("2026-12-10T18:45:00.000Z");
    expect(openDeadlineWhere(now)).toEqual({
      OR: [
        { deadline: { gte: new Date("2026-12-10T00:00:00.000Z") } },
        { deadline: null },
      ],
    });
  });
});
