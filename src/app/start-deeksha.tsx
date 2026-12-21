import { StageIcon } from '../components/StageIcon';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ApiError, api } from '../lib/api';
import { useT } from '../i18n';
import { addDays, fromDay, todayLocal } from '../lib/dates';
import { swamyStage } from '../lib/swamy-stage';
import { deekshaCount, fmtDay, NIYAMALU_CHOICES, titleFor, type DeekshaView } from '../lib/profile';
import { BackBtn, Btn, Card, Check, DateField, ErrorText, Field, H1, KV, Screen, Sub } from '../components/ui';
import { C, SP } from '../lib/theme';

const STEPS = 7;
/** The usual Mandala: the yatra date starts 41 days after the start date, and the Swami can change it. */
const MANDALA = 41;
/** Days from one YYYY-MM-DD day to another. */
const daysBetween = (a: string, b: string) => Math.round((fromDay(b).getTime() - fromDay(a).getTime()) / 864e5);
type GuruRules = { name: string; code: string; items: string[] }[];

/** Starts a Deeksha in seven short steps. Nothing is saved until the last one. */
export default function StartDeeksha() {
  const { t, practice } = useT();
  const [view, setView] = useState<DeekshaView | null>(null);
  const [step, setStep] = useState(1);
  const [date, setDate] = useState(todayLocal());
  const [count, setCount] = useState(1);
  const [chosen, setChosen] = useState<Record<string, boolean>>(Object.fromEntries(NIYAMALU_CHOICES.map((x) => [x, true])));
  const [custom, setCustom] = useState<string[]>([]);
  const [adding, setAdding] = useState('');
  // The yatra date follows the start date (41 days on) until the Swami picks one of their own.
  const [yatraPick, setYatraPick] = useState('');
  const yatra = yatraPick || addDays(date, MANDALA);
  // Practices the Swami's Guruswami set. They are always part of the Deeksha and cannot be unticked.
  const [rules, setRules] = useState<GuruRules>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    api<DeekshaView>('GET', '/deeksha')
      .then((v) => {
        if (v.active) return router.replace('/active-deeksha'); // one Deeksha at a time
        setView(v);
        setCount(deekshaCount(v) + 1);
      })
      .catch((e) => setErr(e instanceof ApiError ? e.message : t.couldNotLoad));
    api<GuruRules>('GET', '/community/guru-niyamalu').then(setRules, () => {}); // none if not linked
  }, [t.couldNotLoad]);

  const done = view?.records.length ?? 0;
  const minCount = done + 1; // the Deekshas in the app always count
  const maxCount = done + 61; // up to 60 before the app
  const mandated = rules.flatMap((g) => g.items);
  const isMandated = (x: string) => mandated.some((m) => m.toLowerCase() === x.toLowerCase());
  const names = [...NIYAMALU_CHOICES, ...custom].filter((x) => !isMandated(x));
  const picked = [...mandated, ...names.filter((x) => chosen[x])];
  const stage = swamyStage(count, t);
  const yatraDays = daysBetween(date, yatra);
  const title = titleFor(count, t);

  const add = () => {
    const x = adding.trim().replace(/\s+/g, ' ');
    if (!x || isMandated(x) || names.some((n) => n.toLowerCase() === x.toLowerCase()) || names.length >= 50) return;
    setCustom([...custom, x]);
    setChosen({ ...chosen, [x]: true });
    setAdding('');
  };
  const activate = async () => {
    if (!view) return;
    setBusy(true);
    setErr('');
    try {
      const prior = count - 1 - done;
      if (prior !== view.priorDeekshas) await api('PATCH', '/me', { priorDeekshas: prior });
      // No title is sent: the app shows the reviewed title for the number, in the chosen language.
      await api('POST', '/deeksha', { startDate: date, yatraDate: yatra, niyamalu: picked.length ? picked : undefined });
      router.replace('/active-deeksha');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
      setBusy(false);
    }
  };

  const body: Record<number, React.ReactNode> = {
    1: (
      <>
        <H1>{t.startQ}</H1>
        <Text style={styles.body}>{t.startIntro}</Text>
        <Sub>{t.startIntroSub}</Sub>
      </>
    ),
    2: (
      <>
        <H1>{t.startDate}</H1>
        <Sub>{t.startDateSub}</Sub>
        <DateField label={t.startDate} value={date} onChange={(v) => setDate(v)} max={todayLocal()} />
      </>
    ),
    3: (
      <>
        <H1>{t.deekshaCount}</H1>
        <Sub>{t.suggestCount((view ? deekshaCount(view) : 0) + 1)}</Sub>
        <View style={styles.stepper}>
          <Pressable accessibilityRole="button" accessibilityLabel={t.decrease} disabled={count <= minCount} onPress={() => setCount(Math.max(minCount, count - 1))} style={styles.stepBtn}>
            <Text style={styles.stepGlyph}>−</Text>
          </Pressable>
          <Text style={styles.stepVal} accessibilityLabel={`${t.deekshaCount}: ${count}`} accessibilityLiveRegion="polite">
            {count}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t.increase} disabled={count >= maxCount} onPress={() => setCount(Math.min(maxCount, count + 1))} style={styles.stepBtn}>
            <Text style={styles.stepGlyph}>+</Text>
          </Pressable>
        </View>
      </>
    ),
    4: (
      <>
        <H1>{t.yourTitle}</H1>
        <Sub>{t.forDeekshaN(count)}</Sub>
        <Card style={styles.titleCard}>
          <View style={styles.medal}>
            <StageIcon name={stage.icon} size={44} color={C.gold} />
          </View>
          <Text style={styles.bigTitle}>{stage.title}</Text>
          {!!stage.symbol && <Text style={styles.symbol}>{stage.symbol}</Text>}
        </Card>
      </>
    ),
    5: (
      <>
        <H1>{t.yourNiyamalu}</H1>
        <Sub>{t.niyamaluSub}</Sub>
        {rules.map((g) => (
          <Card key={g.code} style={{ borderColor: 'rgba(212,173,85,0.5)' }}>
            <View style={styles.guruHead}>
              <Ionicons name="ribbon-outline" size={18} color={C.gold} />
              <Text style={styles.guruTitle}>{t.fromGuruN(g.name)}</Text>
            </View>
            <Sub style={{ fontSize: 13 }}>{t.setByGuru}</Sub>
            {g.items.map((x) => (
              <View key={x} style={styles.lockRow} accessible accessibilityLabel={`${practice(x)}, ${t.setByGuru}`}>
                <View style={styles.lockBox}>
                  <Ionicons name="checkmark" size={18} color="#000" />
                </View>
                <Text style={[styles.body, { flex: 1 }]}>{practice(x)}</Text>
                <Ionicons name="lock-closed" size={16} color={C.gold} />
              </View>
            ))}
          </Card>
        ))}
        <Card>
          {rules.length > 0 && <Text style={styles.guruTitle}>{t.yourPractices}</Text>}
          {names.map((x) => (
            <Check key={x} label={practice(x)} checked={!!chosen[x]} onToggle={() => setChosen({ ...chosen, [x]: !chosen[x] })} />
          ))}
          <Field label={t.addPractice} value={adding} onChangeText={setAdding} maxLength={80} onSubmitEditing={add} returnKeyType="done" />
          <Btn title={t.add} kind="ghost" disabled={!adding.trim()} onPress={add} />
        </Card>
      </>
    ),
    6: (
      <>
        <H1>{t.sabarimalaDate}</H1>
        <Sub>{t.sabarimalaSub}</Sub>
        <DateField label={t.sabarimalaDate} value={yatra} onChange={(v) => setYatraPick(v)} min={date} />
        <View style={styles.yatraNote}>
          <Ionicons name="time-outline" size={18} color={C.gold} />
          <Text style={styles.yatraText}>{t.yatraDaysFrom(yatraDays)}</Text>
          {yatraDays !== MANDALA && (
            <Pressable accessibilityRole="button" onPress={() => setYatraPick('')} hitSlop={8}>
              <Text style={styles.link}>{t.yatraUse41}</Text>
            </Pressable>
          )}
        </View>
      </>
    ),
    7: (
      <>
        <H1>{t.reviewActivate}</H1>
        <Card>
          <KV k={t.deekshaCount} v={count} />
          <KV k={t.swamiTitle} v={title || t.swami} />
          {!!stage.symbol && <KV k={t.symbolLabel} v={stage.symbol} />}
          <KV k={t.startDate} v={fmtDay(date, t)} />
          <KV k={t.niyamalu} v={t.nSelected(picked.length)} />
          <KV k={t.sabarimalaDate} v={fmtDay(yatra, t)} />
        </Card>
      </>
    ),
  };

  return (
    <Screen>
      <BackBtn label={t.back} />
      <Sub style={{ fontSize: 14 }}>{t.stepOf(step, STEPS)}</Sub>
      <View style={styles.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.barFill, { width: `${Math.round((step / STEPS) * 100)}%` }]} />
      </View>
      {view ? body[step] : null}
      <ErrorText>{err}</ErrorText>
      {view && (
        <View style={styles.nav}>
          <View style={{ flex: 1 }}>
            <Btn title={step === 1 ? t.cancel : t.back} kind="ghost" onPress={() => (step === 1 ? router.back() : setStep(step - 1))} />
          </View>
          <View style={{ flex: 1 }}>
            {step < STEPS ? <Btn title={t.next} onPress={() => setStep(step + 1)} disabled={step === 2 && !date} /> : <Btn title={t.activate} onPress={activate} loading={busy} />}
          </View>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { color: C.ink, fontSize: 16, lineHeight: 24 },
  bar: { height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3, backgroundColor: C.saffron },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SP.xl, marginVertical: SP.lg },
  stepBtn: { width: 56, height: 52, borderRadius: 14, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  stepGlyph: { color: C.saffron, fontSize: 26, fontWeight: '700' },
  stepVal: { color: C.ink, fontSize: 36, fontWeight: '700', minWidth: 70, textAlign: 'center', fontVariant: ['tabular-nums'] },
  titleCard: { alignItems: 'center', gap: SP.sm, paddingVertical: SP.xl, borderColor: 'rgba(212,173,85,0.5)' },
  medal: { width: 96, height: 96, borderRadius: 48, borderWidth: 2, borderColor: C.gold, backgroundColor: '#1a140b', alignItems: 'center', justifyContent: 'center', marginBottom: SP.xs },
  bigTitle: { color: C.saffron, fontSize: 30, fontWeight: '700', textAlign: 'center' },
  symbol: { color: C.gold, fontSize: 17, textAlign: 'center' },
  guruHead: { flexDirection: 'row', alignItems: 'center', gap: SP.sm },
  guruTitle: { color: C.gold, fontSize: 15, fontWeight: '700' },
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  lockBox: { width: 26, height: 26, borderRadius: 7, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  yatraNote: { flexDirection: 'row', alignItems: 'center', gap: SP.sm, flexWrap: 'wrap' },
  yatraText: { color: C.ink, fontSize: 15, fontWeight: '600' },
  link: { color: C.saffron, fontSize: 15, fontWeight: '700' },
  nav: { flexDirection: 'row', gap: SP.sm, marginTop: SP.md },
});
