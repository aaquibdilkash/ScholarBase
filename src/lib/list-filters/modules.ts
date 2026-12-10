/**
 * Filter and ordering specs for the opportunity lists.
 *
 * Each module declares its controls once: the list component renders them, the
 * registry hands the same data to the loader, and the page parses them from the
 * URL. Option labels come from the form's own constants so the two cannot
 * drift.
 *
 * Deadline orderings are `asc` with `nulls last` (rolling or undated entries
 * fall to the bottom) and end with `id` so cursor pagination is stable.
 */
import { ADMISSION_LEVELS } from "@/lib/admissions";
import { EMPLOYMENT_TYPES, POSITION_TYPES } from "@/lib/academic-positions";
import { CALL_FOR_PAPER_CATEGORIES } from "@/lib/call-for-papers";
import {
  RESULT_KIND_OPTIONS,
  RESULT_OUTCOME_OPTIONS,
} from "@/lib/results/entry-types";

import type { FilterSpec, ListSortOption } from "./types";

/**
 * Excludes entries whose deadline has passed while keeping rolling/undated
 * (`deadline: null`) entries, which fall to the bottom via `nulls: "last"`.
 *
 * Date inputs are stored at UTC midnight, so comparing against the start of the
 * current UTC day keeps an opportunity closing today open until the day ends.
 */
export function openDeadlineWhere(
  now: Date = new Date(),
): Record<string, unknown> {
  const startOfTodayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  return {
    OR: [{ deadline: { gte: startOfTodayUtc } }, { deadline: null }],
  };
}

const deadlineOrder = [
  { deadline: { sort: "asc", nulls: "last" } },
  { id: "desc" },
];
const startDateOrder = [
  { startDate: { sort: "asc", nulls: "last" } },
  { id: "desc" },
];
const eventDateOrder = [
  { eventDate: { sort: "asc", nulls: "last" } },
  { id: "desc" },
];

const newest: ListSortOption = { value: "newest", label: "Newest" };
const deadlineSort: ListSortOption = {
  value: "deadline",
  label: "Deadline",
  orderBy: deadlineOrder,
  where: () => openDeadlineWhere(),
};

export const ADMISSION_FILTERS: FilterSpec = [
  { key: "level", label: "Level", column: "level", options: ADMISSION_LEVELS },
];

export const ADMISSION_SORTS: readonly ListSortOption[] = [
  newest,
  deadlineSort,
];

export const ACADEMIC_POSITION_FILTERS: FilterSpec = [
  {
    key: "positionType",
    label: "Position type",
    column: "positionType",
    options: POSITION_TYPES,
  },
  {
    key: "employmentType",
    label: "Employment type",
    column: "employmentType",
    options: EMPLOYMENT_TYPES,
  },
];

export const ACADEMIC_POSITION_SORTS: readonly ListSortOption[] = [
  newest,
  deadlineSort,
  { value: "startDate", label: "Start date", orderBy: startDateOrder },
];

export const CALL_FOR_PAPER_FILTERS: FilterSpec = [
  {
    key: "category",
    label: "Category",
    column: "category",
    options: CALL_FOR_PAPER_CATEGORIES,
  },
];

export const CALL_FOR_PAPER_SORTS: readonly ListSortOption[] = [
  newest,
  deadlineSort,
  { value: "eventDate", label: "Event date", orderBy: eventDateOrder },
];

export const RESULT_FILTERS: FilterSpec = [
  {
    key: "kind",
    label: "Post type",
    column: "kind",
    options: RESULT_KIND_OPTIONS,
  },
  {
    key: "type",
    label: "Result type",
    column: "type",
    options: RESULT_OUTCOME_OPTIONS,
  },
];

export const RESULT_SORTS: readonly ListSortOption[] = [
  newest,
  deadlineSort,
];

/** Grants have no enum columns yet; only the deadline ordering applies. */
export const RESEARCH_GRANT_FILTERS: FilterSpec = [];

export const RESEARCH_GRANT_SORTS: readonly ListSortOption[] = [
  newest,
  deadlineSort,
];
