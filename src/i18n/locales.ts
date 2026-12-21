import type { Locale } from './en';

// Every language the app is shown in. Each has one file in this folder holding all of its text.
export type AppLang = 'te' | 'en' | 'ta' | 'kn' | 'ml' | 'hi';
export const APP_LANGS: AppLang[] = ['te', 'en', 'ta', 'kn', 'ml', 'hi'];
export const isAppLang = (v: unknown): v is AppLang => typeof v === 'string' && (APP_LANGS as string[]).includes(v);
export const DEFAULT_LANG: AppLang = 'en';

// A language file is read only when it is first needed: the require runs then, not at start-up. Switching
// languages reads one more file and keeps it for the rest of the session.
const LOAD: Record<AppLang, () => { default: Locale }> = {
  en: () => require('./en'),
  te: () => require('./te'),
  ta: () => require('./ta'),
  kn: () => require('./kn'),
  ml: () => require('./ml'),
  hi: () => require('./hi'),
};
const loaded: Partial<Record<AppLang, Locale>> = {};

export function getLocale(lang: AppLang): Locale {
  return (loaded[lang] ??= LOAD[lang]().default);
}
