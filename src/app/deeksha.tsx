import React, { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Backdrop } from '../components/Backdrop';
import { Card, H1, Sub } from '../components/ui';
import { Footer } from '../components/Footer';
import { C, SP } from '../lib/theme';
import { getLocale, useT, type Locale } from '../i18n';
import type { GuidePart } from '../i18n/types';
import { MALA, type MalaKind } from '../lib/pooja-data';
import { poojaText, script, type PoojaLang } from '../lib/pooja-lang';
import { FS_DEFAULT, clampFs, loadReadingPrefs, pickedLang, saveReadingPrefs } from '../lib/reading-prefs';
import { ReadingTools } from '../components/ReadingTools';

// The Deeksha Guide, in chapters, in the order a Swami lives them. The text of each chapter is in every language
// file in src/i18n (guide.<id>); here are the order, icons, pictures and Maala mantras. Have a Guruswami review
// the text before release. The mantra shows in the step marked mantra, or after the paragraphs when no step is.
type ChapterId = keyof Locale['guide'];
type Chapter = { id: ChapterId; icon: React.ComponentProps<typeof Ionicons>['name']; bg?: ImageSourcePropType; mantra?: MalaKind };

const CHAPTERS: Chapter[] = [
  { id: 'about', icon: 'book-outline', bg: require('../../assets/images/what-is-deeksha.jpg') },
  { id: 'rules', icon: 'list-outline', bg: require('../../assets/images/deeksha-rules.jpg') },
  { id: 'dharana', icon: 'flower-outline', bg: require('../../assets/images/maala-dharana.jpg'), mantra: 'dharana' },
  { id: 'irumudi', icon: 'walk-outline' },
  { id: 'yatra', icon: 'footsteps-outline' },
  { id: 'visarjana', icon: 'leaf-outline', mantra: 'visarjana' },
];

// The picture behind the top of the page, unless a chapter has its own.
const DEFAULT_BG = require('../../assets/images/ayyappa.jpg');

/** The Deeksha Guide. ?ch=<chapter id> opens a chapter, e.g. ?ch=dharana from the Maala Dharana link on Home. */
export default function DeekshaGuide() {
  const { ch } = useLocalSearchParams<{ ch?: string }>();
  const idx = Math.max(0, CHAPTERS.findIndex((c) => c.id === ch));
  const chapter = CHAPTERS[idx];
  const next = CHAPTERS[idx + 1];
  const { t, lang: pref } = useT(); // pref: the profile's language
  const insets = useSafeAreaInsets();
  const bgH = Math.round(useWindowDimensions().height * 0.55); // the picture covers the top of the page
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const tabsY = useRef(0);

  // Language and text size, shared with the Pooja tab (a change here is kept there too). The guide and its
  // mantras show in the language picked here, else the profile's.
  const [mantraLang, setMantraLang] = useState<PoojaLang>(pref);
  const [fs, setFs] = useState(FS_DEFAULT);
  useFocusEffect(
    useCallback(() => {
      loadReadingPrefs().then((s) => {
        if (s.fs) setFs(s.fs);
        setMantraLang(pickedLang(s, pref));
      });
    }, [pref]),
  );
  const size = (d: number) => {
    const n = clampFs(fs + d);
    setFs(n);
    saveReadingPrefs({ fs: n });
  };
  const pickLang = (id: PoojaLang) => {
    setMantraLang(id);
    // The profile's own language needs no override.
    saveReadingPrefs(id === pref ? { pl: null, plBase: null } : { pl: id, plBase: pref });
  };
  const guide = getLocale(mantraLang).guide;
  const part: GuidePart = guide[chapter.id];
  // The guide's text grows and shrinks with the mantra (22 is the default size).
  const k = fs / FS_DEFAULT;
  const body = [styles.body, { fontSize: Math.round(17 * k), lineHeight: Math.round(28 * k) }];
  const bullet = [styles.bullet, { fontSize: Math.round(17 * k), lineHeight: Math.round(28 * k) }];

  const open = (id: string, toTop: boolean) => {
    router.setParams({ ch: id });
    // From the Next card at the bottom, go back up to the chapter buttons.
    if (toTop) scroll.current?.scrollTo({ y: Math.max(0, tabsY.current - SP.sm), animated: true });
  };
  const mantraInStep = !!part.steps?.some((st) => st.mantra);
  const mantraBox = chapter.mantra ? (
    <View style={styles.script}>
      <Text style={styles.mantraName}>{poojaText(MALA[chapter.mantra].title, mantraLang)}</Text>
      {MALA[chapter.mantra].lines.map((l, i) => (
        <Text key={i} style={[styles.line, { fontSize: fs, lineHeight: Math.round(fs * 1.75) }]}>
          {script(l, mantraLang)}
        </Text>
      ))}
    </View>
  ) : null;
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/'));

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* The chapter's picture stays behind the top of the page while the guide scrolls over it. */}
      <Backdrop
        source={chapter.bg ?? DEFAULT_BG}
        height={bgH}
        fadeFrom={0}
        colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.45)', 'rgba(0,0,0,0.85)', C.bg]}
        locations={[0, 0.2, 0.55, 0.8, 1]}
      />
    <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingTop: insets.top + SP.lg, paddingBottom: 96 + insets.bottom, paddingHorizontal: SP.lg, gap: SP.md }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t.goBackLabel} onPress={back} hitSlop={8} style={styles.back}>
        <Text style={styles.backText}>{t.goBack}</Text>
      </Pressable>

      {/* The title sits on the lower part of the picture. */}
      <View style={[styles.hero, { minHeight: Math.round(bgH * 0.5) }]}>
        <H1 style={styles.onPicture}>{t.deekshaRules}</H1>
        <Sub style={[{ color: C.ink }, styles.onPicture]}>{t.deekshaHeroSub}</Sub>
      </View>

      {/* Chapters, numbered in order. */}
      <View onLayout={(e) => (tabsY.current = e.nativeEvent.layout.y)}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SP.sm, paddingHorizontal: SP.lg }} accessibilityRole="tablist" style={{ marginHorizontal: -SP.lg }}>
          {CHAPTERS.map((c, i) => {
            const on = i === idx;
            return (
              <Pressable key={c.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => open(c.id, false)} style={[styles.chip, on && styles.chipOn]}>
                <Text style={[styles.chipNum, on && styles.chipTextOn]}>{i + 1}</Text>
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{guide[c.id].short}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <Card>
        <View style={styles.head}>
          <View style={styles.headIcon}>
            <Ionicons name={chapter.icon} size={22} color={C.gold} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.step}>{t.chapterOf(idx + 1, CHAPTERS.length)}</Text>
            <Text accessibilityRole="header" style={styles.title}>{part.title}</Text>
          </View>
        </View>
        {part.body.map((b, i) => (
          <Text key={i} style={body}>{b}</Text>
        ))}
        {!mantraInStep && mantraBox}
        {part.pointsIntro && <Text style={[...body, styles.pointsIntro]}>{part.pointsIntro}</Text>}
        {part.points?.map((p, i) => (
          <View key={i} style={styles.point}>
            <Text style={bullet}>•</Text>
            <Text style={[...body, { flex: 1 }]}>
              <Text style={styles.pointLabel}>{p.label}</Text> — {p.text}
            </Text>
          </View>
        ))}
        {part.rules?.map((r, i) => (
          <View key={i} style={styles.rule}>
            <Text style={[...body, styles.ruleNum]}>{i + 1}.</Text>
            <Text style={[...body, { flex: 1 }]}>
              {r.split('**').map((seg, j) => (j % 2 ? <Text key={j} style={styles.strong}>{seg}</Text> : seg))}
            </Text>
          </View>
        ))}
        {part.steps?.map((st, i) => (
          <View key={i} style={styles.stepBox}>
            <View style={styles.stepHead}>
              <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>{i + 1}</Text>
              </View>
              <Text accessibilityRole="header" style={styles.stepTitle}>{st.title}</Text>
            </View>
            {st.intro && <Text style={body}>{st.intro}</Text>}
            {st.points.map((pt, j) => (
              <View key={j} style={styles.point}>
                <Text style={bullet}>•</Text>
                <Text style={[...body, { flex: 1 }]}>{pt}</Text>
              </View>
            ))}
            {st.mantra && mantraBox}
            {st.after && <Text style={[...body, styles.after]}>{st.after}</Text>}
          </View>
        ))}
        {part.after && <Text style={[...body, styles.after]}>{part.after}</Text>}
        {part.note && (
          <View style={styles.note}>
            <View style={styles.noteHead}>
              <Ionicons name="information-circle-outline" size={20} color={C.gold} />
              <Text style={styles.noteTitle}>{part.note.title}</Text>
            </View>
            <Text style={styles.noteText}>{part.note.text}</Text>
          </View>
        )}
      </Card>

      {/* What to read next. */}
      {next ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${t.nextRead}: ${guide[next.id].title}`} onPress={() => open(next.id, true)} style={({ pressed }) => [styles.next, pressed && { backgroundColor: C.soft }]}>
          <View style={styles.headIcon}>
            <Ionicons name={next.icon} size={22} color={C.gold} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.step}>{t.nextRead}</Text>
            <Text style={styles.nextTitle}>{guide[next.id].title}</Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color={C.gold} />
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => open(CHAPTERS[0].id, true)} style={styles.again}>
          <Text style={styles.againText}>{t.readFromStart}</Text>
        </Pressable>
      )}

      {chapter.mantra && <Text style={styles.draft}>{t.draftScript}</Text>}
      <Footer />
    </ScrollView>

    {/* Reading controls, as on the Pooja tab. */}
    <ReadingTools lang={mantraLang} fs={fs} bottom={SP.lg + insets.bottom} onPickLang={pickLang} onSize={size} />
    </View>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', paddingHorizontal: SP.md, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.55)' },
  backText: { color: C.saffron, fontSize: 17, fontWeight: '600' },
  hero: { justifyContent: 'flex-end', gap: SP.xs },
  onPicture: { textShadowColor: 'rgba(0,0,0,0.85)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 1 } },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: SP.md, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  chipOn: { backgroundColor: C.gold, borderColor: C.gold },
  chipNum: { color: C.gold, fontSize: 14, fontWeight: '700' },
  chipText: { color: C.ink, fontSize: 15, fontWeight: '600' },
  chipTextOn: { color: '#000' },
  head: { flexDirection: 'row', alignItems: 'center', gap: SP.md },
  headIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  step: { color: C.muted, fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  title: { color: C.ink, fontSize: 21, fontWeight: '700', lineHeight: 28 },
  body: { color: C.ink, fontSize: 17, lineHeight: 28 },
  pointsIntro: { fontWeight: '600', marginTop: SP.xs },
  point: { flexDirection: 'row', gap: SP.sm, paddingLeft: SP.xs },
  bullet: { color: C.gold, fontSize: 17, lineHeight: 28 },
  pointLabel: { fontWeight: '700', color: C.gold },
  after: { color: C.muted, fontStyle: 'italic', marginTop: SP.xs },
  script: { backgroundColor: C.soft, borderLeftWidth: 3, borderLeftColor: C.gold, borderTopRightRadius: 12, borderBottomRightRadius: 12, paddingVertical: SP.md, paddingHorizontal: SP.lg },
  line: { color: C.ink },
  rule: { flexDirection: 'row', gap: SP.sm, paddingTop: SP.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  ruleNum: { color: C.gold, fontWeight: '700', minWidth: 28 },
  strong: { fontWeight: '700', color: C.gold },
  mantraName: { color: C.gold, fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: SP.xs },
  stepBox: { gap: SP.sm, paddingTop: SP.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: SP.sm },
  stepNum: { width: 30, height: 30, borderRadius: 15, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { color: '#000', fontSize: 15, fontWeight: '700' },
  stepTitle: { flex: 1, color: C.ink, fontSize: 18, fontWeight: '700', lineHeight: 24 },
  note: { gap: SP.xs, padding: SP.md, borderRadius: 12, backgroundColor: C.soft, borderWidth: 1, borderColor: C.line, marginTop: SP.sm },
  noteHead: { flexDirection: 'row', alignItems: 'center', gap: SP.xs },
  noteTitle: { color: C.gold, fontSize: 15, fontWeight: '700' },
  noteText: { color: C.ink, fontSize: 15, lineHeight: 24 },
  next: { flexDirection: 'row', alignItems: 'center', gap: SP.md, padding: SP.md, borderRadius: 14, borderWidth: 1, borderColor: C.gold, backgroundColor: C.card },
  nextTitle: { color: C.ink, fontSize: 18, fontWeight: '700' },
  again: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: SP.lg },
  againText: { color: C.saffron, fontSize: 16, fontWeight: '600' },
  draft: { color: C.muted, fontSize: 13, lineHeight: 19, fontStyle: 'italic' },
});
