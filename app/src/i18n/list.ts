import type { TFunction } from 'i18next';

/** "Fatima", "Fatima and Ali", "Fatima, Ali and Noor" — in the current language. */
export function joinNames(t: TFunction, names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  const rest = names.slice(0, -1).join(t('list.separator'));
  return t('list.and', { rest, last: names[names.length - 1] });
}
