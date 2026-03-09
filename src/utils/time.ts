import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

dayjs.extend(utc);
dayjs.extend(timezone);

// ─── Core helpers ─────────────────────────────────────────────────────────────

/** Convert local datetime (in a given tz) to UTC ISO string for storage */
export function toUTC(localISO: string, tz: string): string {
  return dayjs.tz(localISO, tz).utc().toISOString();
}

/** Convert UTC ISO string to local datetime in a given tz */
export function toLocal(utcISO: string, tz: string): dayjs.Dayjs {
  return dayjs.utc(utcISO).tz(tz);
}

/** Format UTC time for display in a given tz */
export function formatTime(utcISO: string, tz: string): string {
  return toLocal(utcISO, tz).format('h:mm A');
}

/** Format UTC date+time for display in a given tz */
export function formatDateTime(utcISO: string, tz: string): string {
  return toLocal(utcISO, tz).format('ddd, MMM D · h:mm A');
}

/** Format just the date */
export function formatDate(utcISO: string, tz: string): string {
  return toLocal(utcISO, tz).format('ddd, MMM D');
}

/** Short timezone label for display e.g. "MDT" */
export function tzAbbr(tz: string): string {
  return dayjs().tz(tz).format('z');
}

// ─── Availability helpers ─────────────────────────────────────────────────────

/** Build UTC ISO from a local date string + time string in a given tz */
export function buildUTC(dateStr: string, timeStr: string, tz: string): string {
  // dateStr: "2025-06-09", timeStr: "14:00"
  return dayjs.tz(`${dateStr} ${timeStr}`, tz).utc().toISOString();
}

/** Get today's date string in a given tz: "2025-06-09" */
export function todayInTz(tz: string): string {
  return dayjs().tz(tz).format('YYYY-MM-DD');
}

/** Get next N days as "YYYY-MM-DD" strings in a given tz */
export function nextDays(n: number, tz: string): string[] {
  const days: string[] = [];
  for (let i = 0; i < n; i++) {
    days.push(dayjs().tz(tz).add(i, 'day').format('YYYY-MM-DD'));
  }
  return days;
}

/** Duration label */
export function durationLabel(min: number): string {
  if (min < 60) return `${min} min`;
  return `${min / 60}h`;
}

/** Check if a UTC window is long enough for a meeting */
export function windowFitsDuration(
  startUTC: string,
  endUTC: string,
  durationMin: number,
): boolean {
  return dayjs.utc(endUTC).diff(dayjs.utc(startUTC), 'minute') >= durationMin;
}

/** Get hour of day (0–23) in local tz from UTC */
export function localHour(utcISO: string, tz: string): number {
  return toLocal(utcISO, tz).hour();
}
