import { CATEGORY_IDS, type CategoryId } from '../categories.ts';

/**
 * India Standard Time helpers. IST is UTC+05:30 with no daylight saving, so a fixed
 * offset is exact — no timezone library needed. All stored times carry "+05:30".
 */
export const IST_OFFSET = '+05:30';
export const IST_TIME_ZONE = 'Asia/Kolkata';
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, '0');

/** Wall-clock parts of an instant, in IST. */
export function istParts(date: Date) {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
  };
}

/** ISO string with +05:30 offset, e.g. 2026-10-08T14:05:00+05:30. */
export function toIstIso(date: Date): string {
  const p = istParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}${IST_OFFSET}`;
}

export function nowIstIso(now: Date = new Date()): string {
  return toIstIso(now);
}

/** Value for <input type="datetime-local">, shown in IST: "2026-10-08T14:05". */
export function toIstLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  return toIstIso(new Date(t)).slice(0, 16);
}

/** Inverse of toIstLocalInput: "2026-10-08T14:05" → "2026-10-08T14:05:00+05:30". */
export function fromIstLocalInput(value: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2})?$/.exec(value.trim());
  return m ? `${m[1]}T${m[2]}:00${IST_OFFSET}` : null;
}

/** YYYYMMDD in IST (used in media keys). */
export function istDateStamp(date: Date): string {
  const p = istParts(date);
  return `${p.year}${pad(p.month)}${pad(p.day)}`;
}

/** End of the IST calendar day containing `iso`, as epoch ms (23:59:59.999 IST). */
export function endOfIstDayMs(iso: string): number {
  const t = Date.parse(iso);
  const dayIndex = Math.floor((t + IST_OFFSET_MS) / DAY_MS);
  return (dayIndex + 1) * DAY_MS - IST_OFFSET_MS - 1;
}

/** Start of the IST calendar day containing `iso`, as epoch ms. */
export function startOfIstDayMs(iso: string): number {
  const t = Date.parse(iso);
  const dayIndex = Math.floor((t + IST_OFFSET_MS) / DAY_MS);
  return dayIndex * DAY_MS - IST_OFFSET_MS;
}

/** Days since 1970-01-01 in IST. Mirrored byte-for-byte by apps/web/public/boot.js. */
export function istDayIndex(now: Date = new Date()): number {
  return Math.floor((now.getTime() + IST_OFFSET_MS) / DAY_MS);
}

/** "Today Agni. Tomorrow Chandra. Another day, Kaal." */
export function dailyTheme(now: Date = new Date()): CategoryId {
  return CATEGORY_IDS[istDayIndex(now) % CATEGORY_IDS.length] as CategoryId;
}

const dateFmt = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});
const dateYearFmt = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const timeFmt = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIME_ZONE,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

/** "Sat, 18 Oct" (adds the year when it differs from `now`). */
export function formatIstDate(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  return istParts(d).year === istParts(now).year ? dateFmt.format(d) : dateYearFmt.format(d);
}

/** "5:00 pm" */
export function formatIstTime(iso: string): string {
  return timeFmt.format(new Date(iso)).replace(/\s?(AM|PM)$/i, (m) => m.toLowerCase());
}

/** Human range for a post/event: "Sat, 18 Oct · 5:00 pm – 9:00 pm", "18 Oct – 20 Oct". */
export function formatIstRange(
  startIso: string | null,
  endIso: string | null,
  allDay: boolean,
  now: Date = new Date(),
): string {
  if (!startIso && !endIso) return '';
  if (startIso && !endIso)
    return allDay
      ? formatIstDate(startIso, now)
      : `${formatIstDate(startIso, now)} · ${formatIstTime(startIso)}`;
  if (!startIso && endIso) return `Until ${formatIstDate(endIso, now)}`;
  const s = startIso as string;
  const e = endIso as string;
  const sameDay = startOfIstDayMs(s) === startOfIstDayMs(e);
  if (allDay)
    return sameDay ? formatIstDate(s, now) : `${formatIstDate(s, now)} – ${formatIstDate(e, now)}`;
  return sameDay
    ? `${formatIstDate(s, now)} · ${formatIstTime(s)} – ${formatIstTime(e)}`
    : `${formatIstDate(s, now)}, ${formatIstTime(s)} – ${formatIstDate(e, now)}, ${formatIstTime(e)}`;
}

/** "in 3 days", "tomorrow", "2 hours ago". */
export function relativeTime(iso: string, now: Date = new Date()): string {
  const rtf = new Intl.RelativeTimeFormat('en-IN', { numeric: 'auto' });
  const diff = Date.parse(iso) - now.getTime();
  const abs = Math.abs(diff);
  if (abs < 60 * 60 * 1000) return rtf.format(Math.round(diff / 60000), 'minute');
  if (abs < DAY_MS) return rtf.format(Math.round(diff / 3600000), 'hour');
  return rtf.format(Math.round(diff / DAY_MS), 'day');
}
