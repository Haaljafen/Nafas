import i18next from 'i18next';

import { addDays, dayTitle, eventWhen, localDate, updatedAgo, weekdayShort } from '@/i18n/time';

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

describe('dates', () => {
  const i18n = i18next.createInstance();
  beforeAll(() => i18n.init({ lng: 'en', resources: { en: { translation: en }, ar: { translation: ar } } }));

  it('steps across months and years', () => {
    expect(addDays('2026-12-07', -6)).toBe('2026-12-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('localDate is the phone’s day (Asia/Bahrain in tests)', () => {
    expect(localDate(new Date('2026-12-07T22:30:00Z'))).toBe('2026-12-08');
  });

  it('English matches the design', () => {
    expect(weekdayShort(i18n.t, '2026-12-01')).toBe('Tue');
    expect(dayTitle(i18n.t, '2026-12-07')).toBe('Monday 7 December');
    expect(eventWhen(i18n.t, '2026-12-07T20:15:00+03:00')).toBe('Mon 7 Dec · 20:15');
  });

  it('Arabic uses Arabic day and month names', async () => {
    await i18n.changeLanguage('ar');
    expect(dayTitle(i18n.t, '2026-12-07')).toBe('الاثنين 7 ديسمبر');
    await i18n.changeLanguage('en');
  });
});
