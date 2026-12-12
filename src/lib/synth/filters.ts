import { JOURNAL_FILTER_SPEC } from "@/lib/list-filters/journal";
import { parseFilterValues } from "@/lib/list-filters/parse";
import type { FilterValues } from "@/lib/list-filters/types";
import type { JournalTierBadge } from "./types";

/**
 * Pure client-safe helpers mirroring Journal Finder's `JOURNAL_FILTER_SPEC`
 * (`src/lib/list-filters/journal.ts`) for local state toggling, query-string
 * serialization, and client-side `.ris`/`.bib` record filtering.
 */
export function toggleSynthJournalFilter(
  current: FilterValues,
  key: string,
  value: string,
): FilterValues {
  const existing = current[key] ?? [];
  const next = existing.includes(value)
    ? existing.filter((v) => v !== value)
    : [...existing, value];
  const draft: FilterValues = { ...current };
  if (next.length > 0) draft[key] = next;
  else delete draft[key];
  return parseFilterValues(JOURNAL_FILTER_SPEC, draft);
}

export function appendJournalFiltersToSearchParams(
  params: URLSearchParams,
  values: FilterValues,
): URLSearchParams {
  const sanitized = parseFilterValues(JOURNAL_FILTER_SPEC, values);
  for (const field of JOURNAL_FILTER_SPEC) {
    const selected = sanitized[field.key];
    if (selected && selected.length > 0) {
      params.set(field.key, selected.join(","));
    }
  }
  return params;
}

export function matchesJournalFilterSpec(
  badge: JournalTierBadge | null | undefined,
  values: FilterValues,
): boolean {
  const sanitized = parseFilterValues(JOURNAL_FILTER_SPEC, values);
  const activeFields = JOURNAL_FILTER_SPEC.filter(
    (f) => (sanitized[f.key]?.length ?? 0) > 0,
  );
  if (activeFields.length === 0) return true;
  if (!badge) return false;

  const badgeRecord = badge as unknown as Record<string, unknown>;
  for (const field of activeFields) {
    const selected = sanitized[field.key] ?? [];
    const allowedDbValues = new Set<string>(
      field.options
        .filter((opt) => selected.includes(opt.value))
        .flatMap((opt) =>
          "matches" in opt && Array.isArray(opt.matches) ? opt.matches : [opt.value],
        ),
    );
    const actualValue = badgeRecord[field.column];
    if (typeof actualValue !== "string" || !allowedDbValues.has(actualValue)) {
      return false;
    }
  }

  return true;
}
