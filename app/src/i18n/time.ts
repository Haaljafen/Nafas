import type { TFunction } from 'i18next';

/** "Updated 10 s ago" / "آخر تحديث قبل 10 ث" from an ISO time. */
export function updatedAgo(t: TFunction, iso: string, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (seconds < 60) return t('time.updatedSeconds', { count: seconds });
  if (seconds < 3600) return t('time.updatedMinutes', { count: Math.floor(seconds / 60) });
  if (seconds < 86_400) return t('time.updatedHours', { count: Math.floor(seconds / 3600) });
  return t('time.updatedDays', { count: Math.floor(seconds / 86_400) });
}
