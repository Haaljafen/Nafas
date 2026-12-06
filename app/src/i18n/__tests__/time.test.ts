import i18next from 'i18next';

import { updatedAgo } from '@/i18n/time';

import ar from '../../../locales/ar.json';
import en from '../../../locales/en.json';

const NOW = Date.parse('2026-12-07T20:15:20+03:00');
const ago = (s: number) => new Date(NOW - s * 1000).toISOString();

describe('updatedAgo', () => {
  const i18n = i18next.createInstance();
  beforeAll(() => i18n.init({ lng: 'en', resources: { en: { translation: en }, ar: { translation: ar } } }));

  it.each([
    [10, 'Updated 10 s ago'],
    [0, 'Updated 0 s ago'],
    [-5, 'Updated 0 s ago'], // device clock slightly ahead
    [125, 'Updated 2 min ago'],
    [7200, 'Updated 2 h ago'],
    [3 * 86_400, 'Updated 3 d ago'],
  ])('%i s → %s', (s, text) => {
    expect(updatedAgo(i18n.t, ago(s), NOW)).toBe(text);
  });

  it('Arabic matches the design', async () => {
    await i18n.changeLanguage('ar');
    expect(updatedAgo(i18n.t, ago(10), NOW)).toBe('آخر تحديث قبل 10 ث');
    await i18n.changeLanguage('en');
  });
});
