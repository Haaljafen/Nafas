/** Test helpers: render a screen inside a real i18next instance with both locale files. */
import { act, render } from '@testing-library/react-native';
import i18next from 'i18next';
import type { ReactElement } from 'react';
import { I18nextProvider, initReactI18next } from 'react-i18next';

import ar from '../locales/ar.json';
import en from '../locales/en.json';

export const locales = { en, ar } as const;
export type Lang = keyof typeof locales;

const i18n = i18next.createInstance();
const ready = i18n.use(initReactI18next).init({
  lng: 'en',
  resources: { en: { translation: en }, ar: { translation: ar } },
  interpolation: { escapeValue: false },
});

export async function renderIn(lang: Lang, ui: ReactElement) {
  await ready;
  // Mounted trees re-render on a language change, so it goes through act.
  await act(async () => {
    await i18n.changeLanguage(lang);
  });
  return render(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>);
}

/** i18next-style interpolation for expected strings in tests. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(values[k]));
}
