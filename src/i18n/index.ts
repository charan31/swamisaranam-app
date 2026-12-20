import { useAuth } from '../lib/auth';
import { DEFAULT_LANG, getLocale, isAppLang, type AppLang } from './locales';

export { APP_LANGS, getLocale, isAppLang, type AppLang } from './locales';
export type { Locale } from './en';

/**
 * The text for the language chosen in Profile (Telugu until one is chosen). Every screen reads its words from t.
 * te is true for Telugu: content written by admins and Guruswamis exists in Telugu and English only, so other
 * languages show the English version of it.
 */
export function useT() {
  const { me } = useAuth();
  const lang: AppLang = isAppLang(me?.language) ? me.language : DEFAULT_LANG;
  const t = getLocale(lang);
  return {
    lang,
    te: lang === 'te',
    t,
    practice: (name: string) => t.practices[name] ?? name,
  };
}
