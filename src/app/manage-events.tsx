import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ApiError, api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useT } from '../i18n';
import { type Event } from '../lib/dates';
import { EventPulse } from '../components/EventPulse';
import { EventSheet } from '../components/EventSheet';
import { EventHeader, EventInfo } from '../components/EventInfo';
import { BackBtn, ErrorText, H1, Screen, Sub } from '../components/ui';
import { C, SP } from '../lib/theme';

/**
 * Administrators post events that every Swami and Guru Swamy sees. A Guru Swamy posts events for the Swamis
 * linked to them, or for everyone nearby, with a category, a Swamis limit, a host, food and a map link. A Swami posts
 * the same kind of event for their Guru Swamy's group (the Guru Swamy and fellow Swamis), or for everyone nearby. Both show on Home and in Community. Either can edit or delete their events.
 * An event's city decides who sees an event for everyone: Swamis within 100 km of it.
 * The page lists the events; adding or changing one opens a sheet from the bottom.
 */

export default function ManageEvents() {
  const { me } = useAuth();
  const guru = me?.role === 'GURUSWAMI';
  const swami = me?.role === 'SWAMI';
  const base = guru ? '/guru/events' : swami ? '/community/my-events' : '/admin/events';
  const { t } = useT();
  const [list, setList] = useState<Event[] | null>(null);
  const [err, setErr] = useState('');
  // The sheet: closed, open to add (event null), or open to change an event.
  const [sheet, setSheet] = useState<{ event: Event | null } | false>(false);

  const load = useCallback(async () => {
    try {
      setList(await api<Event[]>('GET', base));
      setErr('');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotLoad);
    }
  }, [base, t.couldNotLoad]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const remove = (e: Event) =>
    Alert.alert(t.deleteEventTitle, e.title, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.deleteEvent,
        style: 'destructive',
        onPress: async () => {
          try {
            await api('DELETE', `${base}/${e.id}`);
            await load();
          } catch (x) {
            setErr(x instanceof ApiError ? x.message : t.couldNotSave);
          }
        },
      },
    ]);

  const add = () => setSheet({ event: null });

  return (
    <>
      <Screen onRefresh={load}>
        <BackBtn label={t.back} />
        <H1>{guru ? t.groupEvents : swami ? t.myEvents : t.eventsForEveryone}</H1>
        <Sub>{guru ? t.groupEventsSub : swami ? t.myEventsSub : t.eventsForEveryoneSub}</Sub>

        {list && list.length > 0 && (
          <View style={styles.bar}>
            <Text style={styles.count}>{t.upcomingN(list.length)}</Text>
            <AddButton label={t.addAnEvent} onPress={add} small />
          </View>
        )}

        <ErrorText>{err}</ErrorText>

        {list && list.length === 0 && (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Ionicons name="calendar-outline" size={34} color={C.gold} />
            </View>
            <Text style={styles.emptyTitle}>{t.noEvents}</Text>
            <Sub style={{ textAlign: 'center' }}>{t.noEventsSub}</Sub>
            <AddButton label={t.addAnEvent} onPress={add} />
          </View>
        )}

        {list?.map((e) => {
          return (
            <View key={e.id} style={styles.card}>
              <EventHeader event={e} />

              <EventInfo event={e} audience />

              <View style={styles.foot}>
                <View style={{ flex: 1 }}>
                  <EventPulse event={e} onChange={(p) => setList((l) => l && l.map((x) => (x.id === p.id ? { ...x, ...p } : x)))} />
                </View>
                <IconBtn icon="create-outline" label={`${t.editEvent}: ${e.title}`} onPress={() => setSheet({ event: e })} />
                <IconBtn icon="trash-outline" label={`${t.deleteEvent}: ${e.title}`} onPress={() => remove(e)} danger />
              </View>
            </View>
          );
        })}
      </Screen>

      <EventSheet
        visible={!!sheet}
        event={sheet ? sheet.event : null}
        base={base}
        cityHint={guru || swami ? undefined : t.eventCityHint}
        onClose={() => setSheet(false)}
        onSaved={() => {
          setSheet(false);
          load();
        }}
      />
    </>
  );
}

function AddButton({ label, onPress, small }: { label: string; onPress: () => void; small?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.add, small && styles.addSmall, pressed && { opacity: 0.8 }]}>
      <Ionicons name="add" size={small ? 18 : 22} color="#000" />
      <Text style={[styles.addText, small && { fontSize: 14 }]}>{label}</Text>
    </Pressable>
  );
}

function IconBtn({ icon, label, onPress, danger }: { icon: 'create-outline' | 'trash-outline'; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={({ pressed }) => [styles.icon, danger && { borderColor: 'rgba(255,154,143,0.35)' }, pressed && { opacity: 0.7 }]}>
      <Ionicons name={icon} size={19} color={danger ? C.err : C.gold} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SP.sm },
  count: { color: C.gold, fontSize: 13, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' },

  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 50, paddingHorizontal: SP.xl, borderRadius: 999, backgroundColor: C.saffron, alignSelf: 'stretch' },
  addSmall: { minHeight: 40, paddingHorizontal: SP.lg, alignSelf: 'auto' },
  addText: { color: '#000', fontSize: 16, fontWeight: '700' },

  empty: { alignItems: 'center', gap: SP.md, paddingVertical: SP.xl * 1.5, paddingHorizontal: SP.lg, marginTop: SP.md, borderRadius: 20, borderWidth: 1, borderColor: C.line, borderStyle: 'dashed', backgroundColor: C.card },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: C.soft, borderWidth: 1, borderColor: 'rgba(212,173,85,0.4)', alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: C.ink, fontSize: 19, fontWeight: '700' },

  card: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 18, padding: SP.md, gap: SP.md },

  foot: { flexDirection: 'row', alignItems: 'center', gap: SP.sm, paddingTop: SP.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  icon: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
});
