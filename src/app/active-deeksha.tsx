import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ApiError, api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useT } from '../i18n';
import { GuruCodeField } from '../components/GuruCodeField';
import { todayLocal } from '../lib/dates';
import { fmtDay, type Association, type DeekshaView } from '../lib/profile';
import { DeekshaCard } from '../components/DeekshaCard';
import { BackBtn, Btn, Card, Chip, DateField, ErrorText, Field, Screen, Segments, Sub } from '../components/ui';
import { C, SP } from '../lib/theme';

/** The current Deeksha: today's Niyamalu checklist, the Sabarimala date, the Guruswami tag, and ending it. */
export default function ActiveDeeksha() {
  const { me } = useAuth();
  const { t } = useT();
  // Home's Tag a Guruswami link opens this screen with tag=1, which opens the tag form at once.
  const { tag } = useLocalSearchParams<{ tag?: string }>();
  const tagAsked = useRef(tag === '1');
  const [view, setView] = useState<DeekshaView | null>(null);
  const [doneItems, setDoneItems] = useState<string[]>([]);
  const [myGuru, setMyGuru] = useState<Association | null>(null);
  const [err, setErr] = useState('');
  // Tagging a Guruswami
  const [tagging, setTagging] = useState(false);
  const [by, setBy] = useState<'code' | 'name'>('code');
  const [code, setCode] = useState('');
  const [gname, setGname] = useState('');
  const [from, setFrom] = useState(todayLocal());
  const [tagErr, setTagErr] = useState('');
  // Ending it
  const [ending, setEnding] = useState(false);
  const [how, setHow] = useState<'completed' | 'ended'>('completed');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const v = await api<DeekshaView>('GET', '/deeksha');
      if (!v.active) return router.replace('/deeksha-history');
      const n = await api<{ doneItems: string[] }>('GET', '/niyamam/today');
      setView(v);
      setDoneItems(n.doneItems);
      // The Swami's Guruswami from Profile (linked, or a request still waiting): the same Guruswami as this Deeksha's.
      if (me?.role === 'SWAMI') setMyGuru(await api<Association[]>('GET', '/associations').then((as) => as[0] ?? null, () => null));
      setErr('');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotLoad);
    }
  }, [me?.role, t.couldNotLoad]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const active = view?.active;
  useEffect(() => {
    if (!tagAsked.current || !active) return;
    tagAsked.current = false;
    if (active.guruTags.some((g) => !g.to)) return;
    setBy('code');
    setCode(myGuru?.guru.code ?? '');
    setGname('');
    setFrom(todayLocal());
    setTagErr('');
    setTagging(true);
  }, [active, myGuru]);

  const a = active;
  if (!a) {
    return (
      <Screen>
        <BackBtn label={t.back} />
        <ErrorText>{err}</ErrorText>
      </Screen>
    );
  }
  const cur = a.guruTags.find((g) => !g.to);

  const setYatra = async (d: string) => {
    try {
      const v = await api<DeekshaView>('PATCH', `/deeksha/${a.id}`, { yatraDate: d });
      setView(v);
      setErr('');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    }
  };
  const openTag = () => {
    setBy('code');
    setCode(myGuru && myGuru.guru.code !== cur?.code ? myGuru.guru.code : '');
    setGname('');
    setFrom(todayLocal());
    setTagErr('');
    setTagging(true);
  };
  const saveTag = async () => {
    if (by === 'code' && !code.trim()) return setTagErr(t.enterCode);
    if (by === 'name' && !gname.trim()) return setTagErr(t.enterName);
    if (!from || from < a.startDate || from > todayLocal()) return setTagErr(t.tagDateHelp);
    setBusy(true);
    try {
      const body = by === 'code' ? { guruCode: code.trim().toUpperCase(), fromDate: from } : { guruName: gname.trim(), fromDate: from };
      setView(await api<DeekshaView>('POST', `/deeksha/${a.id}/guru-tag`, body));
      setTagging(false);
      load(); // the link in Profile changes with it
    } catch (e) {
      setTagErr(e instanceof ApiError ? e.message : t.couldNotSave);
    } finally {
      setBusy(false);
    }
  };
  const removeTag = () =>
    Alert.alert(t.removeTagQ, cur?.code ? t.removeTagLinked(cur.name) : '', [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.removeTag,
        style: 'destructive',
        onPress: async () => {
          try {
            setView(await api<DeekshaView>('DELETE', `/deeksha/${a.id}/guru-tag`));
            load();
          } catch (e) {
            setErr(e instanceof ApiError ? e.message : t.couldNotSave);
          }
        },
      },
    ]);
  const end = async () => {
    setBusy(true);
    try {
      const note = (how === 'ended' ? t.endedEarlyNote : '') + notes.trim();
      if (note.trim()) await api('PATCH', `/deeksha/${a.id}`, { notes: note.trim().slice(0, 500) });
      await api('POST', `/deeksha/${a.id}/complete`, {});
      router.replace('/deeksha-history');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
      setBusy(false);
    }
  };

  return (
    <Screen>
      <BackBtn label={t.back} />
      <DeekshaCard
        deeksha={{ ...a, dayNumber: a.dayNumber ?? 1 }}
        doneItems={doneItems}
        onDoneItems={setDoneItems}
      />
      <ErrorText>{err}</ErrorText>

      <Card>
        <Text style={styles.cardTitle}>{t.sabarimala}</Text>
        <DateField label={t.sabarimalaDate} value={a.yatraDate ?? ''} onChange={setYatra} min={a.startDate} />
      </Card>

      <Card>
        <Text style={styles.cardTitle}>{t.guruForDeeksha}</Text>
        {cur ? (
          <View style={styles.row}>
            <Text style={styles.body}>{cur.name}</Text>
            {cur.code ? <Chip text={cur.code} tone="gold" /> : null}
          </View>
        ) : myGuru?.status === 'PENDING' ? (
          <Sub>{t.tagPending(myGuru.guru.name)}</Sub>
        ) : (
          <Sub>{t.noGuruTagged}</Sub>
        )}
        {a.guruTags
          .filter((g) => g.to)
          .map((g) => (
            <Sub key={g.id} style={{ fontSize: 14 }}>
              {g.name} · {t.dateRange(fmtDay(g.from, t), fmtDay(g.to, t))}
            </Sub>
          ))}
        {tagging ? (
          <>
            <Segments
              label={t.tagGuru}
              value={by}
              onChange={setBy}
              options={[
                { id: 'code', label: t.onApp },
                { id: 'name', label: t.notOnApp },
              ]}
            />
            {by === 'code' ? (
              <GuruCodeField label={t.guruCode} value={code} onChange={setCode} />
            ) : (
              <Field label={t.guruName} value={gname} onChangeText={setGname} maxLength={80} />
            )}
            <DateField label={t.fromDate} value={from} onChange={setFrom} min={a.startDate} max={todayLocal()} />
            <ErrorText>{tagErr}</ErrorText>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Btn title={t.cancel} kind="ghost" onPress={() => setTagging(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <Btn title={t.save} onPress={saveTag} loading={busy} />
              </View>
            </View>
          </>
        ) : (
          <>
            <Btn title={cur ? t.changeGuru : t.tagGuru} kind="ghost" onPress={openTag} />
            {cur && <Btn title={t.removeTag} kind="ghost" onPress={removeTag} />}
          </>
        )}
        <Sub style={{ fontSize: 13 }}>{t.tagNote}</Sub>
      </Card>

      <Card>
        {ending ? (
          <>
            <Text style={styles.cardTitle}>{t.endQ}</Text>
            <Sub>{t.endSub}</Sub>
            <Segments
              label={t.endDeeksha}
              value={how}
              onChange={setHow}
              options={[
                { id: 'completed', label: t.completed },
                { id: 'ended', label: t.endedEarly },
              ]}
            />
            <Field label={t.notesOptional} value={notes} onChangeText={setNotes} maxLength={400} multiline />
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Btn title={t.keepActive} kind="ghost" onPress={() => setEnding(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <Btn title={t.endDeeksha} kind="danger" onPress={end} loading={busy} />
              </View>
            </View>
          </>
        ) : (
          <Btn title={t.endDeeksha} kind="ghost" onPress={() => setEnding(true)} />
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cardTitle: { color: C.ink, fontSize: 18, fontWeight: '700' },
  body: { color: C.ink, fontSize: 16, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: SP.sm, flexWrap: 'wrap' },
});
