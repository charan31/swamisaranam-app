import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ApiError, api } from '../lib/api';
import { useT } from '../i18n';
import { deekshaCount, recTitle, titleFor, type DeekshaView } from '../lib/profile';
import { BackBtn, Btn, Card, ErrorText, H1, KV, Screen, Sub } from '../components/ui';
import { C, SP } from '../lib/theme';

/** Count, title and the Deekshas before the app, which the Swami can correct. */
export default function Journey() {
  const { t } = useT();
  const [view, setView] = useState<DeekshaView | null>(null);
  const [prior, setPrior] = useState(0);
  const [saved, setSaved] = useState(true);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      const v = await api<DeekshaView>('GET', '/deeksha');
      setView(v);
      setPrior(v.priorDeekshas);
      setSaved(true);
      setErr('');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotLoad);
    }
  }, [t.couldNotLoad]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const step = (d: number) => {
    setPrior((p) => Math.max(0, Math.min(60, p + d)));
    setSaved(false);
  };
  const save = async () => {
    try {
      await api('PATCH', '/me', { priorDeekshas: prior });
      await load();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    }
  };

  const n = view ? deekshaCount({ ...view, priorDeekshas: prior }) : 0;
  const active = view?.active;
  return (
    <Screen>
      <BackBtn label={t.back} />
      <H1>{t.myJourney}</H1>
      <Sub>{t.journeySub}</Sub>
      <ErrorText>{err}</ErrorText>
      {view && (
        <>
          <Card>
            <KV k={t.deekshaCount} v={n} />
            <KV k={t.swamiTitle} v={n ? (active ? recTitle(active, t) : titleFor(n, t) || t.swami) : t.notStarted} />
            <KV k={t.completedDeekshas} v={prior + view.records.length} />
            <KV k={t.currentDeeksha} v={active ? t.dayN(active.dayNumber ?? 1) : t.notActive} />
          </Card>
          <Card>
            <Text style={styles.cardTitle}>{t.earlierDeekshas}</Text>
            <Sub>{t.earlierCount}</Sub>
            <View style={styles.stepper}>
              <Pressable accessibilityRole="button" accessibilityLabel={t.decrease} onPress={() => step(-1)} style={styles.stepBtn} disabled={prior <= 0}>
                <Text style={styles.stepGlyph}>−</Text>
              </Pressable>
              <Text style={styles.stepVal} accessibilityLiveRegion="polite">
                {prior}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t.increase} onPress={() => step(1)} style={styles.stepBtn} disabled={prior >= 60}>
                <Text style={styles.stepGlyph}>+</Text>
              </Pressable>
            </View>
            <Sub style={{ fontSize: 14 }}>{t.earlierSub}</Sub>
            {!saved && <Btn title={t.save} onPress={save} />}
          </Card>
          {active ? <Btn title={t.openDeeksha} onPress={() => router.push('/active-deeksha')} /> : <Btn title={n ? t.startNewDeeksha : t.startDeeksha} onPress={() => router.push('/start-deeksha')} />}
          <Btn title={t.viewHistory} kind="ghost" onPress={() => router.push('/deeksha-history')} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  cardTitle: { color: C.ink, fontSize: 18, fontWeight: '700' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SP.xl, marginVertical: SP.sm },
  stepBtn: { width: 56, height: 52, borderRadius: 14, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  stepGlyph: { color: C.saffron, fontSize: 26, fontWeight: '700' },
  stepVal: { color: C.ink, fontSize: 32, fontWeight: '700', minWidth: 60, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
