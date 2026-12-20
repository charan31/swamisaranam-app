import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ApiError, api } from '../lib/api';
import { useT } from '../i18n';
import { todayLocal } from '../lib/dates';
import { deekshaCount, fmtDay, NIYAMALU_CHOICES, titleFor, type DeekshaView } from '../lib/profile';
import { BackBtn, Btn, Card, Check, DateField, ErrorText, Field, H1, KV, Screen, Sub } from '../components/ui';
import { C, SP } from '../lib/theme';

const STEPS = 7;

/** Starts a Deeksha in seven short steps. Nothing is saved until the last one. */
export default function StartDeeksha() {
  const { t, practice } = useT();
  const [view, setView] = useState<DeekshaView | null>(null);
  const [step, setStep] = useState(1);
  const [date, setDate] = useState(todayLocal());
  const [count, setCount] = useState(1);
  const [chosen, setChosen] = useState<Record<string, boolean>>(Object.fromEntries(NIYAMALU_CHOICES.map((x, i) => [x, i < 5])));
  const [custom, setCustom] = useState<string[]>([]);
  const [adding, setAdding] = useState('');
  const [yatra, setYatra] = useState('');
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
  }, [t.couldNotLoad]);

  const done = view?.records.length ?? 0;
  const minCount = done + 1; // the Deekshas in the app always count
  const maxCount = done + 61; // up to 60 before the app
  const names = [...NIYAMALU_CHOICES, ...custom];
  const picked = names.filter((x) => chosen[x]);
  const title = titleFor(count, t);

  const add = () => {
    const x = adding.trim().replace(/\s+/g, ' ');
    if (!x || names.some((n) => n.toLowerCase() === x.toLowerCase()) || names.length >= 50) return;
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
      await api('POST', '/deeksha', { startDate: date, yatraDate: yatra || undefined, niyamalu: picked.length ? picked : undefined });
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
        <Card style={{ alignItems: 'center' }}>{title ? <Text style={styles.bigTitle}>{title}</Text> : <Text style={styles.body}>{t.noTitleYet}</Text>}</Card>
      </>
    ),
    5: (
      <>
        <H1>{t.yourNiyamalu}</H1>
        <Sub>{t.niyamaluSub}</Sub>
        <Card>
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
        <H1>{t.sabarimala}</H1>
        <Sub>{t.sabarimalaSub}</Sub>
        <DateField label={t.sabarimalaDate} value={yatra} onChange={(v) => setYatra(v)} min={date} optional />
      </>
    ),
    7: (
      <>
        <H1>{t.reviewActivate}</H1>
        <Card>
          <KV k={t.deekshaCount} v={count} />
          <KV k={t.swamiTitle} v={title || t.swami} />
          <KV k={t.startDate} v={fmtDay(date, t)} />
          <KV k={t.niyamalu} v={t.nSelected(picked.length)} />
          <KV k={t.sabarimala} v={yatra ? fmtDay(yatra, t) : t.notSet} />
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
  bigTitle: { color: C.saffron, fontSize: 34, fontWeight: '700', textAlign: 'center' },
  nav: { flexDirection: 'row', gap: SP.sm, marginTop: SP.md },
});
