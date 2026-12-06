/**
 * Turn API codes into text in the current language.
 * An unknown code (newer API than app) falls back to the English text the API sends.
 */
import type { TFunction } from 'i18next';

import type { Assessment } from '@/api/types';

type Codes = Pick<Assessment, 'reason_code' | 'reason' | 'advice_code' | 'advice'>;

export function reasonText(t: TFunction, a: Pick<Codes, 'reason_code' | 'reason'>): string {
  return t(`reason.${a.reason_code}`, { defaultValue: a.reason });
}

export function adviceText(t: TFunction, a: Pick<Codes, 'advice_code' | 'advice'>): string {
  return t(`advice.${a.advice_code}`, { defaultValue: a.advice });
}
