const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function toDate(date: Date | string | number): Date {
  return typeof date === "object" ? date : new Date(date);
}

export function formatDate(date: Date | string | number | null | undefined): string {
  if (!date && date !== 0) return "";
  const dateObj = toDate(date);
  if (isNaN(dateObj.getTime())) return "";

  const month = dateObj.getUTCMonth();
  const day = dateObj.getUTCDate();
  const year = dateObj.getUTCFullYear();

  return `${MONTH_NAMES[month]} ${day}, ${year}`;
}

export function formatDateShort(date: Date | string | number | null | undefined): string {
  if (!date && date !== 0) return "";
  const dateObj = toDate(date);
  if (isNaN(dateObj.getTime())) return "";

  const month = dateObj.getUTCMonth();
  const day = dateObj.getUTCDate();

  return `${MONTH_NAMES[month]} ${day}`;
}

/**
 * Date plus time, in UTC like the rest of this module.
 *
 * UTC rather than the visitor's zone because this runs during server render as
 * well as on the client: a local-time string would differ between the two and
 * break hydration. The "UTC" suffix keeps the value unambiguous.
 */
export function formatDateTime(date: Date | string | number | null | undefined): string {
  if (!date && date !== 0) return "";
  const dateObj = toDate(date);
  if (isNaN(dateObj.getTime())) return "";

  const hours = String(dateObj.getUTCHours()).padStart(2, "0");
  const minutes = String(dateObj.getUTCMinutes()).padStart(2, "0");

  return `${MONTH_NAMES[dateObj.getUTCMonth()]} ${dateObj.getUTCDate()}, ${dateObj.getUTCFullYear()}, ${hours}:${minutes} UTC`;
}
