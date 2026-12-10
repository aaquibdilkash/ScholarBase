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

export const ADMISSION_FILTERS: FilterSpec = [
  { key: "level", label: "Level", column: "level", options: ADMISSION_LEVELS },
];

export const ADMISSION_SORTS: readonly ListSortOption[] = [
  newest,
  { value: "deadline", label: "Deadline", orderBy: deadlineOrder },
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
  { value: "deadline", label: "Deadline", orderBy: deadlineOrder },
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
  { value: "deadline", label: "Deadline", orderBy: deadlineOrder },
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
  { value: "deadline", label: "Deadline", orderBy: deadlineOrder },
];

/** Grants have no enum columns yet; only the deadline ordering applies. */
export const RESEARCH_GRANT_FILTERS: FilterSpec = [];

export const RESEARCH_GRANT_SORTS: readonly ListSortOption[] = [
  newest,
  { value: "deadline", label: "Deadline", orderBy: deadlineOrder },
];
