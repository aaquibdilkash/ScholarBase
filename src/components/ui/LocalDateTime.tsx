"use client";

import { useEffect, useState } from "react";
import { formatDateTime } from "@/utils/date";

/** Shows browser-local time after hydration, with a stable UTC fallback and reference. */
export function LocalDateTime({ date }: { date: Date | string | number | null | undefined }) {
  const utcLabel = formatDateTime(date);
  const [localLabel, setLocalLabel] = useState<string | null>(null);

  useEffect(() => {
    if (!date && date !== 0) return;
    const parsed = typeof date === "object" ? date : new Date(date);
    if (Number.isNaN(parsed.getTime())) return;
    setLocalLabel(
      new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(parsed),
    );
  }, [date]);

  if (!utcLabel) return null;
  return <>{localLabel ?? utcLabel} ({utcLabel})</>;
}
