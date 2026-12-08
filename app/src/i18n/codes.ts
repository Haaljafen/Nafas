/**
 * Turn API codes into text in the current language.
 * An unknown code (newer API than app) falls back to the English text the API sends.
 */
import type { TFunction } from 'i18next';

import type { Assessment } from '@/api/types';
import { INHALER_ADVICE } from '@/profile';

type Codes = Pick<Assessment, 'reason_code' | 'reason' | 'advice_code' | 'advice'>;

export function reasonText(t: TFunction, a: Pick<Codes, 'reason_code' | 'reason'>): string {
  return t(`reason.${a.reason_code}`, { defaultValue: a.reason });
}

/** withInhaler: the user has a reliever inhaler (profile.has_reliever); otherwise the advice doesn't mention one. */
export function adviceText(t: TFunction, a: Pick<Codes, 'advice_code' | 'advice'>, withInhaler: boolean): string {
  if (!withInhaler && (INHALER_ADVICE as readonly string[]).includes(a.advice_code)) return t(`adviceNoInhaler.${a.advice_code}`);
  return t(`advice.${a.advice_code}`, { defaultValue: a.advice });
}
