import AsyncStorage from '@react-native-async-storage/async-storage';
import { isPoojaLang, type PoojaLang } from './pooja-lang';

// Reading settings kept on this phone and shared by the Pooja tab and the Deeksha Guide: text size, the pooja
// type last open, and a language picked on those screens (plBase is the profile language it was picked under,
// so a new profile language wins).
export type ReadingPrefs = { fs?: number; pt?: string; pl?: PoojaLang | null; plBase?: PoojaLang | null };

const KEY = 'ss_pooja_view';
export const FS_MIN = 16;
export const FS_MAX = 36;
export const FS_DEFAULT = 22;
export const clampFs = (n: number) => Math.max(FS_MIN, Math.min(FS_MAX, n));

export async function loadReadingPrefs(): Promise<ReadingPrefs> {
  try {
    const v = await AsyncStorage.getItem(KEY);
    const s = v ? JSON.parse(v) : {};
    return {
      fs: typeof s.fs === 'number' ? clampFs(s.fs) : undefined,
      pt: typeof s.pt === 'string' ? s.pt : undefined,
      pl: isPoojaLang(s.pl) ? s.pl : null,
      plBase: isPoojaLang(s.plBase) ? s.plBase : null,
    };
  } catch {
    return {};
  }
}

/** Merges the change into what is stored. */
export async function saveReadingPrefs(next: ReadingPrefs) {
  try {
    const v = await AsyncStorage.getItem(KEY);
    await AsyncStorage.setItem(KEY, JSON.stringify({ ...(v ? JSON.parse(v) : {}), ...next }));
  } catch {}
}

/** The language a screen shows: one picked on the reading screens, unless the profile language changed since. */
export const pickedLang = (p: ReadingPrefs, pref: PoojaLang): PoojaLang => (p.pl && p.plBase === pref ? p.pl : pref);
