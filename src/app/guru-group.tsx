import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ApiError } from '../lib/api';
import { useT } from '../i18n';
import { loadGroup, type Member } from '../lib/guru';
import { BackBtn, Card, ErrorText, H1, KV, Screen, Sub } from '../components/ui';
import { C, SP } from '../lib/theme';

const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);

/** Totals over what Swamis share. No names, no ranking. */
export default function GuruGroup() {
  const { t } = useT();
  const [members, setMembers] = useState<Member[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(
    async (force = false) => {
      setBusy(true);
      try {
        setMembers((await loadGroup(force)).members);
        setErr('');
      } catch (e) {
        setErr(e instanceof ApiError ? e.message : t.couldNotLoad);
      } finally {
        setBusy(false);
      }
    },
    [t.couldNotLoad],
  );
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const sharing = members.filter((m) => m.share.deeksha);
  const active = sharing.filter((m) => m.summary?.deeksha);
  const nia = members.filter((m) => m.share.niyamam && m.summary?.niyamamToday && m.summary.niyamamToday.total > 0);
  const niaAvg = nia.length ? Math.round(nia.reduce((a, m) => a + m.summary!.niyamamToday!.done / m.summary!.niyamamToday!.total, 0) / nia.length * 100) : 0;
  const pooja = members.filter((m) => m.share.pooja);
  const poojaDone = pooja.filter((m) => m.summary?.poojaToday).length;
  const irum = members.filter((m) => m.share.irumudi && m.summary?.irumudi && m.summary.irumudi.total > 0);
  const irumAvg = irum.length ? Math.round(irum.reduce((a, m) => a + m.summary!.irumudi!.done / m.summary!.irumudi!.total, 0) / irum.length * 100) : 0;

  const num = (m: Member) => m.summary?.deeksha?.number ?? 0;
  const stages: [string, number][] = [
    [t.stage1, active.filter((m) => num(m) === 1).length],
    [t.stage2, active.filter((m) => num(m) === 2).length],
    [t.stage3, active.filter((m) => num(m) >= 3).length],
    [t.notInDeeksha, sharing.length - active.length],
  ];
  const most = Math.max(1, ...stages.map((s) => s[1]));

  return (
    <Screen onRefresh={() => load(true)} refreshing={busy}>
      <BackBtn label={t.toolkit} />
      <H1>{t.groupProgress}</H1>
      <Sub>{t.groupSub}</Sub>
      <ErrorText>{err}</ErrorText>
      <Card>
        <KV k={t.sharingProgress} v={t.ofN(sharing.length, members.length)} />
        <KV k={t.stActive} v={active.length} />
        <KV k={t.avgNia} v={nia.length ? t.avgPct(niaAvg, nia.length) : t.notShared} />
        <KV k={t.poojaDoneN} v={pooja.length ? t.ofN(poojaDone, pooja.length) : t.notShared} />
        <KV k={t.irumudiPrep} v={irum.length ? t.pctReady(irumAvg, irum.length) : t.notShared} />
      </Card>
      <Text style={styles.h2}>{t.byStage}</Text>
      <Card>
        {stages.map(([label, n]) => (
          <View key={label} style={{ gap: 4, marginBottom: SP.xs }}>
            <View style={styles.row}>
              <Text style={styles.body}>{label}</Text>
              <Text style={[styles.body, { fontWeight: '700' }]}>{n}</Text>
            </View>
            <View style={styles.bar} accessibilityElementsHidden importantForAccessibility="no">
              <View style={[styles.fill, { width: `${pct(n, most)}%` }]} />
            </View>
          </View>
        ))}
      </Card>
      <Sub style={{ fontSize: 13 }}>{t.noLeaderboard}</Sub>
    </Screen>
  );
}

const styles = StyleSheet.create({
  h2: { color: C.ink, fontSize: 18, fontWeight: '700', marginTop: SP.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: SP.sm },
  body: { color: C.ink, fontSize: 16, lineHeight: 23 },
  bar: { height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: C.saffron },
});
