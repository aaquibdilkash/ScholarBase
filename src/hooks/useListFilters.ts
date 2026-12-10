"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  buildFilterHref,
  countActiveFilters,
  sanitizeFieldSelection,
  serializeFilterValues,
} from "@/lib/list-filters/parse";
import type { FilterSpec, FilterValues } from "@/lib/list-filters/types";

/**
 * Coalesce rapid chip toggles into one list fetch. The filtered path bypasses
 * the shared list cache, so each change is a database query; a burst of clicks
 * should cost one request, not one per click.
 */
export const FILTER_DEBOUNCE_MS = 250;

/**
 * Filter state for a list page.
 *
 * `values` updates immediately so the chips feel instant; `appliedValues` is
 * what the list should fetch, debounced. The URL mirrors `appliedValues` with a
 * shallow `replaceState`, so a filtered view stays shareable and refreshable
 * without an RSC navigation. Other params (`q`, `tab`) are preserved.
 */
export function useListFilters(
  spec: FilterSpec,
  pathname: string,
  initialValues: FilterValues = {},
) {
  const [values, setValues] = useState<FilterValues>(initialValues);
  const [appliedValues, setAppliedValues] = useState<FilterValues>(initialValues);

  const toggle = useCallback(
    (key: string, option: string) => {
      const field = spec.find((entry) => entry.key === key);
      if (!field) return;

      setValues((previous) => {
        const current = previous[key] ?? [];
        const selected = current.includes(option)
          ? current.filter((value) => value !== option)
          : [...current, option];
        // Spec order keeps the URL canonical; sanitizing drops options the new
        // selection disables (picking "Formerly indexed" clears quartiles).
        const ordered = sanitizeFieldSelection(field, selected);

        const next = { ...previous };
        if (ordered.length > 0) next[key] = ordered;
        else delete next[key];
        return next;
      });
    },
    [spec],
  );

  const clearField = useCallback((key: string) => {
    setValues((previous) => {
      if (!(key in previous)) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  }, []);

  const clearAll = useCallback(() => setValues({}), []);

  // Debounce the fetch-relevant values. Comparing serialized forms avoids
  // replacing state with an equal selection (which would churn query keys).
  useEffect(() => {
    const timer = setTimeout(() => {
      setAppliedValues((previous) =>
        serializeFilterValues(previous) === serializeFilterValues(values)
          ? previous
          : values,
      );
    }, FILTER_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [values]);

  // Shallow URL sync: no RSC fetch, no skeleton, but reload/share still works.
  useEffect(() => {
    const href = buildFilterHref(
      pathname,
      window.location.search,
      spec,
      appliedValues,
    );
    if (`${window.location.pathname}${window.location.search}` !== href) {
      window.history.replaceState(null, "", href);
    }
  }, [pathname, spec, appliedValues]);

  const activeCount = useMemo(() => countActiveFilters(values), [values]);
  const appliedCount = useMemo(
    () => countActiveFilters(appliedValues),
    [appliedValues],
  );

  return {
    values,
    appliedValues,
    activeCount,
    appliedCount,
    /** Chips changed but the debounced fetch values have not caught up. */
    isDebouncing: activeCount !== appliedCount,
    toggle,
    clearField,
    clearAll,
  };
}
