/**
 * i18n: English + Arabic. Arabic switches the whole layout to RTL.
 *
 * React Native only applies a direction change after a restart, so
 * setLanguage() saves the choice, flips I18nManager and reloads the app.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import * as Updates from 'expo-updates';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { DevSettings, I18nManager, Platform } from 'react-native';

import ar from '../../locales/ar.json';
import en from '../../locales/en.json';

export const LANGUAGES = ['en', 'ar'] as const;
export type Language = (typeof LANGUAGES)[number];

const LANGUAGE_KEY = 'nafas.language';
// Guards against a reload loop if the native side ever refuses the direction change.
const RELOADED_FOR_KEY = 'nafas.rtlReloadedFor';

export const isRTLLanguage = (lang: string): boolean => lang === 'ar';

function isLanguage(value: unknown): value is Language {
  return LANGUAGES.includes(value as Language);
}

function deviceLanguage(): Language {
  return getLocales()[0]?.languageCode === 'ar' ? 'ar' : 'en';
}

/** Saved choice first, then the phone's language, then English. */
export async function loadLanguage(): Promise<Language> {
  const saved = await AsyncStorage.getItem(LANGUAGE_KEY);
  return isLanguage(saved) ? saved : deviceLanguage();
}

async function reloadApp(): Promise<void> {
  try {
    await Updates.reloadAsync(); // release builds (the APK)
  } catch {
    DevSettings.reload(); // dev builds: reloadAsync is not available in development
  }
}

/** Makes the layout direction match the language. Reloads the app when it has to. */
async function applyDirection(lang: Language): Promise<void> {
  const rtl = isRTLLanguage(lang);

  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') {
      document.documentElement.dir = rtl ? 'rtl' : 'ltr';
      document.documentElement.lang = lang;
    }
    return;
  }

  I18nManager.allowRTL(true);
  if (I18nManager.isRTL === rtl) {
    await AsyncStorage.removeItem(RELOADED_FOR_KEY);
    return;
  }
  I18nManager.forceRTL(rtl);
  if ((await AsyncStorage.getItem(RELOADED_FOR_KEY)) === lang) return; // already tried once
  await AsyncStorage.setItem(RELOADED_FOR_KEY, lang);
  await reloadApp();
}

export async function initI18n(): Promise<typeof i18n> {
  const lang = await loadLanguage();
  if (!i18n.isInitialized) {
    await i18n.use(initReactI18next).init({
      resources: { en: { translation: en }, ar: { translation: ar } },
      lng: lang,
      fallbackLng: 'en',
      interpolation: { escapeValue: false }, // React already escapes
    });
  }
  await applyDirection(lang);
  return i18n;
}

/** Changes the language, saves it, and flips RTL (reloads the app if the direction changes). */
export async function setLanguage(lang: Language): Promise<void> {
  await AsyncStorage.setItem(LANGUAGE_KEY, lang);
  await i18n.changeLanguage(lang);
  await applyDirection(lang);
}

export default i18n;
