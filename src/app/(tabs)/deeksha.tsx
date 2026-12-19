import React, { useCallback, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ApiError, api } from '../../lib/api';
import { Btn, Card, Chip, DateField, ErrorText, Field, H1, Screen, Sub } from '../../components/ui';
import { daysUntil, prettyDay, todayLocal } from '../../lib/dates';
import { C } from '../../lib/theme';

type Tag = { id: string; name: string; code: string | null; from: string; to: string | null };
type Rec = { id: string; number: number; title: string; status: string; startDate: string; yatraDate: string | null; endDate: string | null; dayNumber: number | null; guruTags: Tag[] };
type View_ = { priorDeekshas: number; active: Rec | null; records: Rec[] };

const heading = (r: Rec) => `Deeksha ${r.number}${r.title ? ` · ${r.title}` : ''}`;

export default function Deeksha() {
  const [data, setData] = useState<View_ | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [start, setStart] = useState(todayLocal());
  const [yatra, setYatra] = useState('');
  const [tagMode, setTagMode] = useState<null | 'code' | 'name'>(null);
  const [tagVal, setTagVal] = useState('');

  const load = useCallback(async () => {
    setBusy(true);
    try {
      setData(await api<View_>('GET', '/deeksha'));
      setErr('');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Could not load.');
    } finally {
      setBusy(false);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const act = async (fn: () => Promise<View_>) => {
    setErr('');
    setBusy(true);
    try {
      setData(await fn());
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const begin = () =>
    act(async () => {
      const r = await api<View_>('POST', '/deeksha', { startDate: start, yatraDate: yatra || undefined });
      setYatra('');
      return r;
    });
  const complete = (r: Rec) =>
    Alert.alert('Complete this Deeksha?', 'It moves to your history with today as the end date.', [
      { text: 'Not yet', style: 'cancel' },
      { text: 'Complete', onPress: () => act(() => api<View_>('POST', `/deeksha/${r.id}/complete`, {})) },
    ]);
  const tag = (r: Rec) =>
    act(async () => {
      const body = tagMode === 'code' ? { guruCode: tagVal.trim() } : { guruName: tagVal.trim() };
      const v = await api<View_>('POST', `/deeksha/${r.id}/guru-tag`, body);
      setTagMode(null);
      setTagVal('');
      return v;
    });
  const untag = (r: Rec) => act(() => api<View_>('DELETE', `/deeksha/${r.id}/guru-tag`));

  const a = data?.active;
  const current = a?.guruTags.find((t) => !t.to);

  return (
    <Screen onRefresh={load} refreshing={busy}>
      <H1>Deeksha</H1>
      <ErrorText>{err}</ErrorText>

      {data && !a && (
        <Card>
          <Text style={{ color: C.ink, fontSize: 18, fontWeight: '700' }}>Start a Deeksha</Text>
          <Sub>Choose the day your Deeksha began. The Yatra date is optional.</Sub>
          <DateField label="Start date" value={start} onChange={setStart} max={todayLocal()} />
          <DateField label="Yatra date (optional)" value={yatra} onChange={setYatra} min={start} optional />
          <Btn title="Start Deeksha" loading={busy} onPress={begin} />
        </Card>
      )}

      {a && (
        <Card>
          <Text style={{ color: C.ink, fontSize: 20, fontWeight: '700' }}>{heading(a)}</Text>
          <Text style={{ color: C.saffron, fontSize: 28, fontWeight: '700' }}>Day {a.dayNumber ?? 1}</Text>
          <Sub>Started {prettyDay(a.startDate)}</Sub>
          {!!a.yatraDate && (
            <Sub>
              Yatra {prettyDay(a.yatraDate)}
              {daysUntil(a.yatraDate) > 0 ? ` · in ${daysUntil(a.yatraDate)} days` : daysUntil(a.yatraDate) === 0 ? ' · today' : ''}
            </Sub>
          )}

          <Text style={{ color: C.muted, fontSize: 13, fontWeight: '600', marginTop: 6 }}>GURUSWAMI</Text>
          {current ? <Chip tone="ok" text={`${current.name}${current.code ? ' · ' + current.code : ''}`} /> : <Chip tone="bad" text="No Guruswami tagged" />}
          <Sub>A tag is only a label. It gives the Guruswami no access to your information.</Sub>

          {tagMode ? (
            <View style={{ gap: 8 }}>
              <Field
                label={tagMode === 'code' ? 'Guruswami code' : 'Guruswami name'}
                value={tagVal}
                onChangeText={setTagVal}
                autoCapitalize={tagMode === 'code' ? 'characters' : 'words'}
                autoCorrect={false}
                maxLength={tagMode === 'code' ? 20 : 80}
              />
              <Btn title="Save tag" loading={busy} disabled={!tagVal.trim()} onPress={() => tag(a)} />
              <Btn title="Cancel" kind="ghost" onPress={() => { setTagMode(null); setTagVal(''); }} />
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <Btn title={current ? 'Change Guruswami by code' : 'Tag a Guruswami by code'} kind="ghost" onPress={() => setTagMode('code')} />
              <Btn title="Tag a Guruswami who is not on the app" kind="ghost" onPress={() => setTagMode('name')} />
              {!!current && <Btn title="Remove current tag" kind="ghost" onPress={() => untag(a)} />}
            </View>
          )}

          <View style={{ height: 8 }} />
          <Btn title="Complete this Deeksha" kind="danger" onPress={() => complete(a)} />
        </Card>
      )}

      {data && data.records.length > 0 && (
        <>
          <Text style={{ color: C.muted, fontSize: 13, fontWeight: '600', marginTop: 8 }}>HISTORY</Text>
          {data.records.map((r) => (
            <Card key={r.id}>
              <Text style={{ color: C.ink, fontSize: 17, fontWeight: '700' }}>{heading(r)}</Text>
              <Sub>
                {prettyDay(r.startDate)} to {prettyDay(r.endDate)}
              </Sub>
              {r.guruTags.length === 0 ? (
                <Chip tone="bad" text="No Guruswami tagged" />
              ) : (
                r.guruTags.map((t) => <Chip key={t.id} tone="ok" text={`${t.name} · ${prettyDay(t.from)}${t.to ? ' to ' + prettyDay(t.to) : ''}`} />)
              )}
            </Card>
          ))}
        </>
      )}
      {data && data.priorDeekshas > 0 && <Sub>Deekshas before you joined the app: {data.priorDeekshas}.</Sub>}
    </Screen>
  );
}
