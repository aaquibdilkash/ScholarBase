"use client";

import { useEffect, useState } from "react";
import { formatDate } from "@/utils/date";

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/**
 * Formats an activity date in the viewer's browser timezone after mount while
 * keeping SSR/initial hydration identical to `formatDate` (UTC). Prevents
 * midnight timezone drift (e.g., Dec 12 IST showing Dec 11 UTC) without React
 * hydration mismatches. Archival citation dates should keep `formatDate` UTC.
 */
export function LocalDate({
  date,
}: {
  date: Date | string | number | null | undefined;
}) {
  const utcFallback = formatDate(date);
  const [localLabel, setLocalLabel] = useState<string | null>(null);

  useEffect(() => {
    if (!date && date !== 0) return;
    const parsed = typeof date === "object" ? date : new Date(date);
    if (isNaN(parsed.getTime())) return;
    setLocalLabel(
      `${MONTH_NAMES[parsed.getMonth()]} ${parsed.getDate()}, ${parsed.getFullYear()}`,
    );
  }, [date]);

  if (!utcFallback) return null;
  return <>{localLabel ?? utcFallback}</>;
}
