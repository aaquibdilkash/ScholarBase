"use client";

import { useEffect, useState } from "react";
import { formatDateTime } from "@/utils/date";

/** Shows browser-local date and time after hydration, with UTC preserved in `title`. */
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
  const iso =
    typeof date === "object" && date !== null
      ? date.toISOString()
      : date !== null && date !== undefined
        ? new Date(date).toISOString()
        : undefined;
  return (
    <time dateTime={iso} title={utcLabel}>
      {localLabel ?? utcLabel}
    </time>
  );
}
