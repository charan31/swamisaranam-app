import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ApiError, api } from '../lib/api';
import { useT } from '../i18n';
import type { Event, Pulse } from '../lib/dates';
import { C, SP } from '../lib/theme';
import { placesLeft } from '../lib/event-meta';

/**
 * Thumbs up / thumbs down with their counts. Everyone sees the counts. Whoever posted the event sees them without
 * being able to tap. Tapping the chosen answer again clears it. On a full event (its Swamis limit reached) only
 * those already coming can keep or clear their answer; the others see the thumbs up greyed out.
 */
export function EventPulse({ event, onChange }: { event: Event; onChange: (p: Pulse) => void }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const answer = async (interested: boolean) => {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      const same = event.myResponse === (interested ? 'INTERESTED' : 'NOT_INTERESTED');
      const p = same
        ? await api<Pulse>('DELETE', `/community/events/${event.id}/response`)
        : await api<Pulse>('PUT', `/community/events/${event.id}/response`, { interested });
      onChange(p);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    } finally {
      setBusy(false);
    }
  };

  const full = placesLeft(event) === 0;
  const pill = (interested: boolean) => {
    const on = event.myResponse === (interested ? 'INTERESTED' : 'NOT_INTERESTED');
    const shut = interested && full && !on;
    const count = interested ? event.interested : event.notInterested;
    const label = `${interested ? t.interested : t.notInterested}: ${count}${shut ? `, ${t.evFull}` : ''}`;
    const icon = interested ? (on ? 'thumbs-up' : 'thumbs-up-outline') : on ? 'thumbs-down' : 'thumbs-down-outline';
    const body = (
      <>
        <Ionicons name={icon} size={20} color={on ? '#000' : interested ? C.saffron : C.muted} />
        <Text style={[styles.count, on && { color: '#000' }]}>{count}</Text>
      </>
    );
    if (event.own || shut) {
      return (
        <View accessible accessibilityLabel={label} style={[styles.pill, styles.still, shut && { opacity: 0.45 }]}>
          {body}
        </View>
      );
    }
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: on, busy }}
        onPress={() => answer(interested)}
        hitSlop={4}
        style={({ pressed }) => [styles.pill, on && styles.on, pressed && { opacity: 0.7 }]}
      >
        {body}
      </Pressable>
    );
  };

  return (
    <View style={{ gap: SP.xs }}>
      <View style={styles.row}>
        {pill(true)}
        {pill(false)}
      </View>
      {!!err && <Text style={styles.err}>{err}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: SP.sm },
  pill: { minHeight: 44, minWidth: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: SP.md, borderRadius: 999, borderWidth: 1, borderColor: C.line },
  still: { borderColor: 'transparent', backgroundColor: C.card },
  on: { backgroundColor: C.saffron, borderColor: C.saffron },
  count: { color: C.ink, fontSize: 15, fontWeight: '700' },
  err: { color: C.err, fontSize: 14 },
});
