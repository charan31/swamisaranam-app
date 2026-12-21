import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { ApiError, api } from '../../lib/api';
import { useT } from '../../i18n';
import { POOJA, POOJA_TYPES, type Bi, type PoojaType } from '../../lib/pooja-data';
import { POOJA_LANGS, poojaText, script, type PoojaLang } from '../../lib/pooja-lang';
import { FS_DEFAULT, clampFs, loadReadingPrefs, saveReadingPrefs } from '../../lib/reading-prefs';
import { Backdrop } from '../../components/Backdrop';
import { ReadingTools } from '../../components/ReadingTools';
import { Footer } from '../../components/Footer';
import { sharePoojaPdf } from '../../lib/pooja-pdf';
import { Btn, Card, ErrorText, H1 } from '../../components/ui';
import { C, SP } from '../../lib/theme';

// Pictures shown at the end of a step (PoojaStep.image).
const STEP_IMAGES = { achamanam: require('../../../assets/images/achamanam.jpg') };

/**
 * The daily pooja, step by step. The text lives in lib/pooja-data. Marking today's pooja done is at the end;
 * the Guruswami is told only when the Swami shares daily pooja with them.
 */
export default function Pooja() {
  const insets = useSafeAreaInsets();
  const bgH = Math.round(useWindowDimensions().height * 0.5); // the altar picture covers the top half
  const headH = bgH - insets.top - 8; // the title sits on the lower part of the picture, the tabs just below it
  const { t, lang: pref } = useT(); // pref: the profile's language
  // The pooja follows the profile's language. A language picked here is kept for this screen until the
  // profile's language changes (plBase is the profile language it was picked under).
  const [override, setOverride] = useState<{ pl: PoojaLang; plBase: PoojaLang } | null>(null);
  const lang: PoojaLang = override && override.plBase === pref ? override.pl : pref;
  const [pdfBusy, setPdfBusy] = useState(false);
  const L = (b: Bi) => poojaText(b, lang);
  const [pt, setPt] = useState<PoojaType>('full');
  const [fs, setFs] = useState(FS_DEFAULT);
  const [done, setDone] = useState(false);
  const [shares, setShares] = useState(false); // shares daily pooja with an active Guruswami
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  // The picture stays put while the steps scroll over it, and dims as they do.
  const scrollY = useRef(new Animated.Value(0)).current;
  const lastY = useRef(0);
  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
    useNativeDriver: true,
    listener: (e: { nativeEvent: { contentOffset: { y: number } } }) => {
      lastY.current = e.nativeEvent.contentOffset.y;
    },
  });
  const dim = scrollY.interpolate({ inputRange: [0, headH], outputRange: [0, 0.8], extrapolate: 'clamp' });
  // The frosted header appears only once the tabs are pinned.
  const pinned = scrollY.interpolate({ inputRange: [headH - 24, headH], outputRange: [0, 1], extrapolate: 'clamp' });
  const glass = (
    <>
      <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)' }]} />
    </>
  );

  // Text size, pooja type and language are remembered on the phone. Read again on focus: the Deeksha Guide
  // shares the language and text size.
  useFocusEffect(
    useCallback(() => {
      loadReadingPrefs().then((s) => {
        if (s.fs) setFs(s.fs);
        const type = POOJA_TYPES.find((x) => x.id === s.pt);
        if (type) setPt(type.id);
        setOverride(s.pl && s.plBase ? { pl: s.pl, plBase: s.plBase } : null);
      });
    }, []),
  );
  const size = (d: number) => {
    const n = clampFs(fs + d);
    setFs(n);
    saveReadingPrefs({ fs: n });
  };
  const pick = (id: PoojaType) => {
    setPt(id);
    saveReadingPrefs({ pt: id });
    // With the tabs pinned, a new pooja starts at its first step; at the top, stay at the top.
    if (lastY.current > headH) scroll.current?.scrollTo({ y: headH, animated: false });
  };
  const downloadPdf = async () => {
    if (pdfBusy) return;
    setPdfBusy(true);
    try {
      await sharePoojaPdf(pt, lang, t.draftScript);
    } catch {
      setErr(t.pdfFailed);
    } finally {
      setPdfBusy(false);
    }
  };
  const pickLang = (id: PoojaLang) => {
    const next = id === pref ? null : { pl: id, plBase: pref }; // the profile's own language needs no override
    setOverride(next);
    saveReadingPrefs({ pl: next?.pl ?? null, plBase: next?.plBase ?? null });
  };

  const load = useCallback(async () => {
    try {
      const p = await api<{ done: boolean }>('GET', '/pooja/today');
      setDone(p.done);
      setErr('');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotLoad);
    }
    // Only a Swami has Guruswami links; for anyone else this simply finds none.
    api<{ status: string; share?: { pooja: boolean } }[]>('GET', '/associations')
      .then((as) => setShares(as.some((a) => a.status === 'ACTIVE' && !!a.share?.pooja)))
      .catch(() => setShares(false));
  }, [t.couldNotLoad]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const markDone = async () => {
    setBusy(true);
    try {
      await api('PUT', '/pooja/today', {});
      setDone(true);
      setErr('');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    } finally {
      setBusy(false);
    }
  };

  let n = 0;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Backdrop
        source={require('../../../assets/images/pooja-altar.jpg')}
        label={t.poojaAltar}
        height={bgH}
        fadeFrom={0.35}
        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.35)', 'rgba(0,0,0,0.8)', C.bg]}
        locations={[0, 0.3, 0.7, 0.9]}
      />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: dim }]} />

      <Animated.ScrollView
        ref={scroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
        stickyHeaderIndices={[1]}
        style={{ marginTop: insets.top }}
        contentContainerStyle={{ paddingBottom: 96 }}
      >
        <View style={{ height: headH, paddingHorizontal: SP.lg, paddingTop: SP.sm, paddingBottom: SP.sm, justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' }}>
            <Pressable accessibilityRole="button" accessibilityLabel={t.downloadPdf} accessibilityState={{ busy: pdfBusy }} onPress={downloadPdf} hitSlop={8} style={[styles.back, styles.pdfBtn]}>
              {pdfBusy ? <ActivityIndicator color={C.saffron} /> : <Ionicons name="download-outline" size={18} color={C.saffron} />}
              <Text style={styles.backText}>PDF</Text>
            </Pressable>
          </View>
          <H1 style={styles.onPicture}>{t.dailyPooja}</H1>
        </View>

        {/* Pinned under the status bar while the steps scroll. */}
        <View style={styles.tabsBar}>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.glassEdge, { opacity: pinned }]}>
            {glass}
          </Animated.View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SP.sm, paddingHorizontal: SP.lg }} accessibilityRole="tablist">
          {POOJA_TYPES.map((p) => {
            const on = p.id === pt;
            return (
              <Pressable key={p.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => pick(p.id)} style={[styles.chip, on && styles.chipOn]}>
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{L(p.name)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        </View>

        <View style={{ paddingHorizontal: SP.lg, paddingTop: SP.sm, gap: SP.md }}>

        {POOJA[pt].map((sec) => (
          <View key={sec.key} style={{ gap: SP.md }}>
            {sec.title && (
              <Text accessibilityRole="header" style={styles.section}>
                {L(sec.title)}
              </Text>
            )}
            {sec.steps.map((st) => {
              n += 1;
              return (
                <Card key={`${sec.key}-${n}`}>
                  <Text accessibilityRole="header" style={styles.stepTitle}>
                    {n}. {L(st.title)}
                  </Text>
                  {st.about && <Text style={styles.about}>{L(st.about)}</Text>}
                  <Text style={styles.how}>{L(st.how)}</Text>
                  {st.lines.length > 0 && (
                    <View style={styles.script}>
                      {st.lines.map((l, i) =>
                        l ? (
                          <Text key={i} style={[styles.line, { fontSize: fs, lineHeight: Math.round(fs * 1.75) }]}>
                            {/* A no-break space keeps the ॥ with its word when a line wraps. */}
                            {script(l, lang).replace(/ ([॥।|]+)$/, '\u00A0$1')}
                          </Text>
                        ) : (
                          <View key={i} style={{ height: Math.round(fs * 0.8) }} />
                        ),
                      )}
                    </View>
                  )}
                  {st.note && (
                    <View style={styles.note}>
                      <Text style={styles.noteText}>{L(st.note)}</Text>
                    </View>
                  )}
                  {st.image && <Image source={STEP_IMAGES[st.image]} resizeMode="cover" style={styles.stepImage} accessibilityLabel={L(st.title)} />}
                </Card>
              );
            })}
          </View>
        ))}

        <Card>
          <Text style={styles.doneTitle}>{t.finishedPooja}</Text>
          {done ? (
            <>
              <Text style={styles.doneNow}>{t.doneForToday}</Text>
              <Text style={styles.how}>{shares ? t.guruWasTold : t.onlyYouSee}</Text>
            </>
          ) : (
            <>
              <Text style={styles.how}>{shares ? t.guruWillBeTold : t.staysPrivate}</Text>
              <Btn title={t.markPoojaDone} onPress={markDone} loading={busy} />
            </>
          )}
          <ErrorText>{err}</ErrorText>
        </Card>
        <Card>
          <Text style={styles.doneTitle}>{t.downloadPdf}</Text>
          <Text style={styles.how}>{t.downloadPdfSub}</Text>
          <Btn title={`${t.downloadPdf} · ${POOJA_LANGS.find((l) => l.id === lang)!.label}`} kind="ghost" onPress={downloadPdf} loading={pdfBusy} />
        </Card>
        <Text style={styles.draft}>{t.draftScript}</Text>
        <Footer />
        </View>
      </Animated.ScrollView>
      {/* The status bar area joins the pinned tabs as one frosted header. */}
      <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, overflow: 'hidden', opacity: pinned }}>
        {glass}
      </Animated.View>

      {/* Reading controls, floating bottom right while the steps scroll. */}
      <ReadingTools lang={lang} fs={fs} onPickLang={pickLang} onSize={size} />
    </View>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', paddingHorizontal: SP.md, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.55)' },
  pdfBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  onPicture: { textShadowColor: 'rgba(0,0,0,0.85)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 1 } },
  tabsBar: { paddingVertical: SP.sm },
  glassEdge: { overflow: 'hidden', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.18)' },
  backText: { color: C.saffron, fontSize: 17, fontWeight: '600' },
  chip: { minHeight: 44, paddingHorizontal: SP.lg, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, justifyContent: 'center' },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipText: { color: C.ink, fontSize: 15, fontWeight: '600' },
  chipTextOn: { color: '#000' },
  section: { color: C.muted, fontSize: 13, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginTop: SP.md },
  stepTitle: { color: C.ink, fontSize: 20, fontWeight: '700', lineHeight: 26 },
  how: { color: C.muted, fontSize: 14, lineHeight: 20 },
  about: { color: C.gold, fontSize: 15, lineHeight: 22, fontStyle: 'italic' },
  stepImage: { alignSelf: 'center', width: 224, height: 140, borderRadius: 12, marginTop: SP.xs },
  script: { backgroundColor: C.soft, borderLeftWidth: 3, borderLeftColor: C.gold, borderTopRightRadius: 12, borderBottomRightRadius: 12, paddingVertical: SP.md, paddingHorizontal: SP.lg, marginTop: SP.xs },
  line: { color: C.ink },
  note: { alignSelf: 'flex-start', backgroundColor: C.soft, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10 },
  noteText: { color: C.warn, fontSize: 12, fontWeight: '600' },
  doneTitle: { color: C.ink, fontSize: 18, fontWeight: '700' },
  doneNow: { color: C.ok, fontSize: 16, fontWeight: '700' },
  draft: { color: C.muted, fontSize: 13, lineHeight: 19, fontStyle: 'italic' },
});
