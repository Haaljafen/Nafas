import i18next from 'i18next';

import { ADVICE_CODES, LIKELY_SOURCES, READING_LEVELS, REASON_CODES } from '@/api/types';
import { adviceText, reasonText } from '@/i18n/codes';

import ar from '../../../locales/ar.json';
import en from '../../../locales/en.json';

function keys(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

describe('locales', () => {
  it('English and Arabic have the same keys', () => {
    expect(keys(ar).sort()).toEqual(keys(en).sort());
  });

  it('no empty strings', () => {
    const values = (o: object): unknown[] => Object.values(o).flatMap((v) => (v && typeof v === 'object' ? values(v) : [v]));
    [...values(en), ...values(ar)].forEach((v) => expect(typeof v === 'string' && v.trim().length > 0).toBe(true));
  });

  it('decision words are exactly Stay / Careful / Leave in English', () => {
    expect(en.decision.Stay).toBe('Stay');
    expect(en.decision.Careful).toBe('Careful');
    expect(en.decision.Leave).toBe('Leave');
  });

  it('Arabic decision words match the design', () => {
    expect([ar.decision.Stay, ar.decision.Careful, ar.decision.Leave]).toEqual(['ابقَ', 'احذر', 'غادر']);
  });

  it('every pollution class has a label', () => {
    for (const p of ['clean', 'dust', 'smoke', 'smell', 'stuffy'] as const) {
      expect(en.pollution[p]).toBeTruthy();
      expect(ar.pollution[p]).toBeTruthy();
    }
  });

  it.each([
    ['reason', REASON_CODES],
    ['advice', ADVICE_CODES],
    ['source', LIKELY_SOURCES],
    ['reading.level', READING_LEVELS],
  ] as const)('every %s code is translated in both languages', (group, codes) => {
    const flat = (o: object) => new Set(keys(o));
    for (const code of codes) {
      expect(flat(en)).toContain(`${group}.${code}`);
      expect(flat(ar)).toContain(`${group}.${code}`);
    }
  });
});

describe('reasonText / adviceText', () => {
  const i18n = i18next.createInstance();
  beforeAll(() =>
    i18n.init({ lng: 'ar', resources: { en: { translation: en }, ar: { translation: ar } }, interpolation: { escapeValue: false } }),
  );

  it('translates a known code', () => {
    expect(reasonText(i18n.t, { reason_code: 'pm_rising', reason: 'Fine particles are rising fast' })).toBe(ar.reason.pm_rising);
    expect(adviceText(i18n.t, { advice_code: 'ventilate', advice: 'Open a window' }, false)).toBe(ar.advice.ventilate);
  });

  it('mentions the inhaler only for a user with a reliever', () => {
    expect(adviceText(i18n.t, { advice_code: 'leave_room_inhaler', advice: '' }, true)).toBe(ar.advice.leave_room_inhaler);
    expect(adviceText(i18n.t, { advice_code: 'leave_room_inhaler', advice: '' }, false)).toBe(ar.adviceNoInhaler.leave_room_inhaler);
    expect(adviceText(i18n.t, { advice_code: 'close_windows', advice: '' }, false)).toBe(ar.adviceNoInhaler.close_windows);
  });

  it('falls back to the English text for an unknown code', () => {
    const unknown = { reason_code: 'new_code', reason: 'Something new' } as unknown as Parameters<typeof reasonText>[1];
    expect(reasonText(i18n.t, unknown)).toBe('Something new');
  });
});
