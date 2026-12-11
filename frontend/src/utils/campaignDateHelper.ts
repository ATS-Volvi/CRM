/**
 * Converts a local datetime-local input string (e.g. '2026-10-15T14:30') into a UTC ISO 8601 string.
 */
export function localDateTimeToUtcIso(localDateTimeStr: string): string {
  if (!localDateTimeStr) return "";
  const date = new Date(localDateTimeStr);
  if (isNaN(date.getTime())) return "";
  return date.toISOString();
}

/**
 * Converts a UTC ISO string (or Date object) to a formatted local date & time display string.
 */
export function utcIsoToLocalDisplay(utcIsoStr: string | Date | null | undefined): string {
  if (!utcIsoStr) return "";
  const date = typeof utcIsoStr === "string" ? new Date(utcIsoStr) : utcIsoStr;
  if (isNaN(date.getTime())) return "";
  return date.toLocaleString();
}

/**
 * Formats a future local timestamp (default +1 minute) as `YYYY-MM-DDTHH:mm`
 * for `<input type="datetime-local" min={...} />` in the browser's local timezone.
 */
export function formatLocalDateTimeMin(offsetMs: number = 60000): string {
  const date = new Date(Date.now() + offsetMs);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
