import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ApiError, api } from '../lib/api';
import { useT } from '../i18n';
import { deekshaCount, fmtDay, recTitle, type DeekshaRec, type DeekshaView } from '../lib/profile';
import { BackBtn, Btn, Card, Chip, ErrorText, H1, Screen, Sub } from '../components/ui';
import { C, SP } from '../lib/theme';

/** Every Deeksha, newest first, with the Guruswami tagged on each. */
export default function DeekshaHistory() {
  const { t, practice } = useT();
  const [view, setView] = useState<DeekshaView | null>(null);
  const [err, setErr] = useState('');

  useFocusEffect(
    useCallback(() => {
      api<DeekshaView>('GET', '/deeksha')
        .then((v) => {
          setView(v);
          setErr('');
        })
        .catch((e) => setErr(e instanceof ApiError ? e.message : t.couldNotLoad));
    }, [t.couldNotLoad]),
  );

  const tags = (r: DeekshaRec) =>
    r.guruTags.map((g) => (
      <Sub key={g.id} style={{ fontSize: 14 }}>
        {t.guruswami}: {g.name}
        {g.code ? ` · ${g.code}` : ''} · {t.dateRange(fmtDay(g.from, t), g.to ? fmtDay(g.to, t) : t.now)}
      </Sub>
    ));

  const a = view?.active;
  const done = view ? view.records.slice().reverse() : [];
  return (
    <Screen>
      <BackBtn label={t.back} />
      <H1>{t.historyTitle}</H1>
      <Sub>{t.historySub}</Sub>
      <ErrorText>{err}</ErrorText>
      {a && (
        <Card style={{ borderColor: C.gold }}>
          <View style={styles.rowBetween}>
            <Text style={styles.title}>{t.deekshaLine(a.number, recTitle(a, t))}</Text>
            <Chip text={t.active} tone="gold" />
          </View>
          <Sub style={{ fontSize: 14 }}>{t.startedOn(fmtDay(a.startDate, t))}</Sub>
          {tags(a)}
          <Btn title={t.openDeeksha} kind="ghost" onPress={() => router.push('/active-deeksha')} />
        </Card>
      )}
      {done.map((r) => (
        <Card key={r.id}>
          <View style={styles.rowBetween}>
            <Text style={styles.title}>{t.deekshaLine(r.number, recTitle(r, t))}</Text>
            <Chip text={t.completed} tone="ok" />
          </View>
          <Sub style={{ fontSize: 14 }}>{t.dateRange(fmtDay(r.startDate, t), fmtDay(r.endDate, t))}</Sub>
          {r.niyamalu.length > 0 && <Sub style={{ fontSize: 14 }}>{r.niyamalu.map(practice).join(', ')}</Sub>}
          {!!r.notes && <Text style={styles.body}>{r.notes}</Text>}
          {tags(r)}
        </Card>
      ))}
      {!!view?.priorDeekshas && (
        <Card>
          <View style={styles.rowBetween}>
            <Text style={styles.title}>{t.earlierN(view.priorDeekshas)}</Text>
            <Chip text={t.imported} />
          </View>
          <Sub style={{ fontSize: 14 }}>{t.importedSub}</Sub>
        </Card>
      )}
      {view && deekshaCount(view) === 0 && (
        <Card>
          <Text style={styles.title}>{t.noRecords}</Text>
          <Sub>{t.journeyStarts}</Sub>
        </Card>
      )}
      {view && !a && <Btn title={deekshaCount(view) ? t.startNewDeeksha : t.startDeeksha} onPress={() => router.push('/start-deeksha')} />}
      <Btn title={t.editEarlier} kind="ghost" onPress={() => router.push('/journey')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { color: C.ink, fontSize: 17, fontWeight: '700', flexShrink: 1 },
  body: { color: C.ink, fontSize: 15, lineHeight: 22 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SP.sm },
});
