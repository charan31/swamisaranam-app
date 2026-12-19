import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import { ApiError, api } from '../../lib/api';
import { Btn, Card, Check, ErrorText, Field, H1, Screen, Sub } from '../../components/ui';
import { todayLocal } from '../../lib/dates';
import { C } from '../../lib/theme';

type Active = { id: string; number: number; dayNumber: number | null } | null;
type Nia = { names: string[]; done: boolean[]; day: string };

// Starting list. Each Swami can add or remove practices. Only the counts go to the server.
const DEFAULT_NIA = ['Dawn bath and pooja', 'Black dress', 'Evening bhajan', 'Sattvic food only', 'No footwear', 'Daily Saranam chanting'];
const key = (id: string) => `nia:${id}`;

export default function Pooja() {
  const [active, setActive] = useState<Active>(null);
  const [loaded, setLoaded] = useState(false);
  const [poojaDone, setPoojaDone] = useState(false);
  const [nia, setNia] = useState<Nia | null>(null);
  const [adding, setAdding] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const [p, d] = await Promise.all([api<{ done: boolean }>('GET', '/pooja/today'), api<{ active: Active }>('GET', '/deeksha')]);
      setPoojaDone(p.done);
      setActive(d.active);
      if (d.active) {
        const raw = await AsyncStorage.getItem(key(d.active.id));
        let n: Nia | null = null;
        try {
          n = raw ? JSON.parse(raw) : null;
        } catch {}
        const today = todayLocal();
        if (!n) n = { names: DEFAULT_NIA, done: DEFAULT_NIA.map(() => false), day: today };
        else if (n.day !== today) n = { ...n, done: n.names.map(() => false), day: today }; // a new day starts unticked
        setNia(n);
      } else setNia(null);
      setErr('');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Could not load.');
    } finally {
      setBusy(false);
      setLoaded(true);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const markPooja = async () => {
    setErr('');
    try {
      await api('PUT', '/pooja/today', {});
      setPoojaDone(true);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Could not save.');
    }
  };

  const saveNia = async (next: Nia, sync: boolean) => {
    if (!active) return;
    setNia(next);
    await AsyncStorage.setItem(key(active.id), JSON.stringify(next));
    if (sync && next.names.length > 0) {
      try {
        await api('PUT', '/niyamam/today', { done: next.done.filter(Boolean).length, total: next.names.length });
      } catch (e) {
        setErr(e instanceof ApiError ? e.message : 'Could not save.');
      }
    }
  };
  const toggle = (i: number) => nia && saveNia({ ...nia, done: nia.done.map((d, j) => (j === i ? !d : d)) }, true);
  const remove = (i: number) => nia && saveNia({ ...nia, names: nia.names.filter((_, j) => j !== i), done: nia.done.filter((_, j) => j !== i) }, true);
  const add = () => {
    const t = adding.trim();
    if (!t || !nia || nia.names.length >= 50) return;
    setAdding('');
    saveNia({ ...nia, names: [...nia.names, t], done: [...nia.done, false] }, true);
  };

  const doneCount = nia ? nia.done.filter(Boolean).length : 0;

  return (
    <Screen onRefresh={load} refreshing={busy}>
      <H1>Pooja</H1>
      <ErrorText>{err}</ErrorText>

      <Card>
        <Text style={{ color: C.ink, fontSize: 18, fontWeight: '700' }}>Daily pooja</Text>
        <Sub>{poojaDone ? 'Done for today.' : 'Mark it when you finish. Your Guruswami is told only if you chose to share it.'}</Sub>
        <Btn title={poojaDone ? 'Done today ✓' : 'Mark today’s pooja done'} kind={poojaDone ? 'ghost' : 'primary'} disabled={poojaDone} onPress={markPooja} />
        <Btn title="Open pooja steps" kind="ghost" onPress={() => router.push('/pooja-steps')} />
      </Card>

      <Card>
        <Text style={{ color: C.ink, fontSize: 18, fontWeight: '700' }}>Niyamalu today</Text>
        {!loaded ? null : !active || !nia ? (
          <>
            <Sub>Start a Deeksha to track your Niyamalu.</Sub>
            <Btn title="Go to Deeksha" kind="ghost" onPress={() => router.navigate('/deeksha')} />
          </>
        ) : (
          <>
            <Sub>
              {doneCount} of {nia.names.length} done · Deeksha {active.number}
              {active.dayNumber ? `, day ${active.dayNumber}` : ''}
            </Sub>
            {nia.names.map((n, i) => (
              <View key={n + i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Check label={n} checked={!!nia.done[i]} onToggle={() => toggle(i)} />
                </View>
                <Btn title="Remove" kind="ghost" onPress={() => remove(i)} />
              </View>
            ))}
            <Field label="Add a practice" value={adding} onChangeText={setAdding} maxLength={80} onSubmitEditing={add} returnKeyType="done" />
            <Btn title="Add" kind="ghost" disabled={!adding.trim()} onPress={add} />
          </>
        )}
      </Card>
    </Screen>
  );
}
