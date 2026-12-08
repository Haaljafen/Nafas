import type { TFunction } from 'i18next';

/** "Updated 10 s ago" / "آخر تحديث قبل 10 ث" from an ISO time. */
export function updatedAgo(t: TFunction, iso: string, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (seconds < 60) return t('time.updatedSeconds', { count: seconds });
  if (seconds < 3600) return t('time.updatedMinutes', { count: Math.floor(seconds / 60) });
  if (seconds < 86_400) return t('time.updatedHours', { count: Math.floor(seconds / 3600) });
  return t('time.updatedDays', { count: Math.floor(seconds / 86_400) });
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "20:15": 24-hour clock in the phone's time zone, Western digits in both languages (as in the design). */
export function clockTime(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "1:45" for a countdown in seconds. */
export function minutesSeconds(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

/** "2026-12-07": the phone's local day. */
export function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The day n days after a YYYY-MM-DD date (n may be negative). */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + n));
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
}

function parts(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return { weekday: new Date(Date.UTC(y, m - 1, d)).getUTCDay(), day: d, month: m - 1 };
}

/** Day number of a YYYY-MM-DD date. */
export const dayOfMonth = (date: string): number => parts(date).day;

/** "Tue" / "الثلاثاء" for the day strip. Names come from the locale files, not Intl, so both languages look the same on every phone. */
export function weekdayShort(t: TFunction, date: string): string {
  return t(`date.weekdayShort.${parts(date).weekday}`);
}

/** "Monday 7 December" (long) or "Mon 7 Dec" (short). */
export function dayTitle(t: TFunction, date: string, form: 'long' | 'short' = 'long'): string {
  const p = parts(date);
  const suffix = form === 'long' ? 'Long' : 'Short';
  return t('date.dayTitle', { weekday: t(`date.weekday${suffix}.${p.weekday}`), day: p.day, month: t(`date.month${suffix}.${p.month}`) });
}

/** "Mon 7 Dec · 20:15" for an ISO time, in the phone's time zone. */
export function eventWhen(t: TFunction, iso: string): string {
  return `${dayTitle(t, localDate(new Date(iso)), 'short')} · ${clockTime(iso)}`;
}

/** "7 Dec", or "7 Dec 2026" with the year. */
export function dayMonth(t: TFunction, date: string, withYear = false): string {
  const p = parts(date);
  const values = { day: p.day, month: t(`date.monthShort.${p.month}`), year: date.slice(0, 4) };
  return withYear ? t('date.dayMonthYear', values) : t('date.dayMonth', values);
}

/** "1 – 7 Dec 2026", "8 Nov – 7 Dec 2026" or "8 Dec 2025 – 7 Dec 2026"; one day is "7 Dec 2026". */
export function rangeTitle(t: TFunction, from: string, to: string): string {
  if (from === to) return dayMonth(t, to, true);
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  const start = sameYear && from.slice(0, 7) === to.slice(0, 7) ? String(parts(from).day) : dayMonth(t, from, !sameYear);
  return t('date.range', { from: start, to: dayMonth(t, to, true) });
}

/** "Mon 7 Dec", with the year ("Mon 7 Dec 2026") when asked. */
export function dayTitleShort(t: TFunction, date: string, withYear = false): string {
  const title = dayTitle(t, date, 'short');
  return withYear ? `${title} ${date.slice(0, 4)}` : title;
}

/** Month index 0–11 of a YYYY-MM-DD date. */
export const monthIndex = (date: string): number => parts(date).month;

/** Weekday 0 (Sunday)–6 of a YYYY-MM-DD date. */
export const weekday = (date: string): number => parts(date).weekday;
