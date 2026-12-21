import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Font from 'expo-font';
import { useT, type AppLang } from '../i18n';
import { SHARANU_GHOSHA } from '../lib/pooja-data';
import { SHARANU_GHOSHA_EN } from '../lib/sharanu-ghosha-en';
import { script } from '../lib/pooja-lang';
import { loadReadingPrefs, pickedLang } from '../lib/reading-prefs';
import { C, SP } from '../lib/theme';
import { Card } from './ui';
import { ChantCounter, useChantCount } from './ChantCounter';

const N = SHARANU_GHOSHA.length;

/**
 * A traditional book face for each script: the Tiro family (Telugu, Tamil, Kannada, Devanagari), Manjari for
 * Malayalam and Cormorant Garamond for English. Only the current language's font is loaded, when the card first
 * shows, so the others cost nothing at start-up.
 */
const FONT: Record<AppLang, { family: string; load: () => number; size: number }> = {
  te: { family: 'TiroTelugu_400Regular', load: () => require('@expo-google-fonts/tiro-telugu/400Regular').TiroTelugu_400Regular, size: 28 },
  ta: { family: 'TiroTamil_400Regular', load: () => require('@expo-google-fonts/tiro-tamil/400Regular').TiroTamil_400Regular, size: 24 },
  kn: { family: 'TiroKannada_400Regular', load: () => require('@expo-google-fonts/tiro-kannada/400Regular').TiroKannada_400Regular, size: 27 },
  hi: { family: 'TiroDevanagariHindi_400Regular', load: () => require('@expo-google-fonts/tiro-devanagari-hindi/400Regular').TiroDevanagariHindi_400Regular, size: 28 },
  ml: { family: 'Manjari_700Bold', load: () => require('@expo-google-fonts/manjari/700Bold').Manjari_700Bold, size: 26 },
  en: { family: 'CormorantGaramond_600SemiBold', load: () => require('@expo-google-fonts/cormorant-garamond/600SemiBold').CormorantGaramond_600SemiBold, size: 30 },
};

function useScriptFont(lang: AppLang) {
  const f = FONT[lang];
  const [ready, setReady] = useState(() => Font.isLoaded(f.family));
  useEffect(() => {
    if (Font.isLoaded(f.family)) return setReady(true);
    setReady(false);
    let live = true;
    Font.loadAsync({ [f.family]: f.load() })
      .then(() => live && setReady(true))
      .catch(() => {}); // stays on the system font
    return () => {
      live = false;
    };
  }, [f]);
  return ready ? f.family : undefined;
}

/**
 * Line i of the Ghosha in the reader's script; English uses the hand-checked spellings. Every line ends with the call
 * "Saranam Ayyappa": it always starts a new line, and its two words are joined by a no-break space so they stay
 * together as one.
 */
function chantLine(i: number, lang: AppLang): string {
  const words = (lang === 'en' ? SHARANU_GHOSHA_EN[i] : script(SHARANU_GHOSHA[i], lang)).trim().split(/\s+/);
  return `${words.slice(0, -2).join(' ')}\n${words.slice(-2).join('\u00A0')}`;
}

/**
 * The Sri Ayyappa Swamy Sharanu Ghosha on Home, chanted with the counter: the line shown is the one to chant now,
 * and each tap on the counter counts it and moves to the next. 108 taps go through the whole Ghosha once (one mala),
 * then it starts again from the first line. Built in: no server, no administrator.
 *
 * The Ghosha is shown in the language picked in the Pooja tab, as most Swamis read the Ghosha and the pooja in the
 * same language. Without one picked there it follows the app's language. It is read again each time Home is shown,
 * so a change in the Pooja tab shows here on return.
 */
export function SaranamCard() {
  const { t, lang: pref } = useT();
  const [picked, setPicked] = useState<AppLang | null>(null);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      loadReadingPrefs().then((p) => live && setPicked(pickedLang(p, pref)));
      return () => {
        live = false;
      };
    }, [pref]),
  );
  const lang: AppLang = picked ?? pref;
  const family = useScriptFont(lang);
  const { count, tap, reset } = useChantCount();
  const lines = useMemo(() => SHARANU_GHOSHA.map((_, i) => chantLine(i, lang)), [lang]);
  const size = FONT[lang].size;
  const lineStyle = [styles.line, { fontSize: size, lineHeight: Math.round(size * 1.55), fontFamily: family, fontWeight: family ? ('normal' as const) : ('700' as const) }];

  // The line area keeps one height for all 108 lines, the height of the tallest, so the tile does not
  // grow and shrink as the Swamy chants. Every line is laid out once, invisibly, at the tile's own width
  // and font; this is redone only when the language, the font or the width changes.
  const [width, setWidth] = useState(0);
  const key = `${lang}|${family ?? ''}|${Math.round(width)}`;
  const [fixed, setFixed] = useState<{ key: string; h: number } | null>(null);
  const seen = useRef<{ key: string; n: number; max: number }>({ key: '', n: 0, max: 0 });
  const measuring = width > 0 && fixed?.key !== key;
  const onMeasure = (h: number) => {
    if (seen.current.key !== key) seen.current = { key, n: 0, max: 0 };
    const m = seen.current;
    m.n += 1;
    m.max = Math.max(m.max, h);
    if (m.n === N) setFixed({ key, h: Math.ceil(m.max) });
  };

  return (
    <Card style={styles.card}>
      <LinearGradient pointerEvents="none" colors={['rgba(240,144,58,0.16)', 'rgba(240,144,58,0)']} style={styles.glow} />

      <View style={styles.head}>
        <View style={styles.rule} />
        <Text style={styles.cat}>{t.saranuGhosha}</Text>
        <View style={styles.rule} />
      </View>

      <View
        style={[styles.lineBox, fixed && { height: fixed.h }]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      >
        {measuring && (
          <View key={key} style={styles.measure} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {lines.map((l, i) => (
              <Text key={i} style={[lineStyle, styles.measureLine]} onLayout={(e) => onMeasure(e.nativeEvent.layout.height)}>
                {l}
              </Text>
            ))}
          </View>
        )}
        <Text accessibilityLiveRegion="polite" style={lineStyle}>
          {lines[count % N]}
        </Text>
      </View>

      <ChantCounter count={count} onTap={tap} onReset={reset} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderColor: C.gold, overflow: 'hidden', gap: SP.md },
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: 180 },
  head: { flexDirection: 'row', alignItems: 'center', gap: SP.sm },
  rule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: C.gold, opacity: 0.6 },
  cat: { color: C.saffron, fontSize: 13, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase' },
  lineBox: { minHeight: 110, justifyContent: 'center' },
  line: { color: '#f6e6c4', textAlign: 'center', paddingHorizontal: SP.xs },
  // Off-screen copies used only to find the tallest line; each sits at the top so none affects another.
  measure: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0 },
  measureLine: { position: 'absolute', top: 0, left: 0, right: 0 },
});
