import { useCallback, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ApiError, api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useT } from '../i18n';
import { eventWhere, formatEventTime, todayLocal, type Event } from '../lib/dates';
import { CityField } from '../components/CityField';
import { EventPulse } from '../components/EventPulse';
import { BackBtn, Btn, Card, DateField, ErrorText, Field, H1, Screen, Sub, TimeField } from '../components/ui';
import { C } from '../lib/theme';

/**
 * Administrators post events that every Swami and Guruswami sees. A Guruswami posts events that only
 * the Swamis linked to them see. Both show on Home and in Community. Either can edit or delete their events.
 * An event's city decides who sees an event for everyone: Swamis within 100 km of it.
 */

/** A stored start time as the India date and time the form shows. */
const istParts = (iso: string) => {
  const s = new Date(Date.parse(iso) + 330 * 60_000).toISOString();
  return { date: s.slice(0, 10), time: s.slice(11, 16) };
};
export default function ManageEvents() {
  const { me } = useAuth();
  const guru = me?.role === 'GURUSWAMI';
  const base = guru ? '/guru/events' : '/admin/events';
  const { t } = useT();
  const [list, setList] = useState<Event[]>([]);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayLocal());
  const [time, setTime] = useState('18:00');
  const [venue, setVenue] = useState('');
  const [city, setCity] = useState('');
  const [placeId, setPlaceId] = useState<string | null>(null);
  // The event being edited. null = the form adds a new event.
  const [editing, setEditing] = useState<string | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setList(await api<Event[]>('GET', base));
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotLoad);
    }
  }, [base, t.couldNotLoad]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const reset = () => {
    setEditing(null);
    setTitle('');
    setVenue('');
    setCity('');
    setPlaceId(null);
    setDate(todayLocal());
    setTime('18:00');
  };

  const startEdit = (e: Event) => {
    setErr('');
    setEditing(e.id);
    setTitle(e.title);
    setVenue(e.venue);
    setCity(e.place?.name ?? '');
    setPlaceId(e.place?.id ?? null);
    // Older events may have no date or no time: the form starts them at today and 6 PM, to be corrected.
    const p = e.startsAt ? istParts(e.startsAt) : null;
    setDate(p && p.date >= todayLocal() ? p.date : todayLocal());
    setTime(p && !e.allDay ? p.time : '18:00');
    scroll.current?.scrollTo({ y: 0, animated: true });
  };

  const save = async () => {
    setErr('');
    setBusy(true);
    try {
      // The date and time picked are India time, the same as the server and every other screen.
      // Both are required, so every event has a date and a time.
      const startsAt = `${date}T${time}:00+05:30`;
      // A city typed without picking a suggestion is kept in the venue line, so it is not lost.
      const typed = !placeId && city.trim() ? city.trim() : '';
      const v = [venue.trim(), typed].filter(Boolean).join(', ');
      const body = { title: title.trim(), startsAt, allDay: false, venue: v || undefined, placeId: placeId ?? null };
      if (editing) await api('PATCH', `${base}/${editing}`, body);
      else await api('POST', base, body);
      reset();
      await load();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    } finally {
      setBusy(false);
    }
  };

  const remove = (e: Event) =>
    Alert.alert(t.deleteEventTitle, e.title, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.deleteEvent,
        style: 'destructive',
        onPress: async () => {
          try {
            await api('DELETE', `${base}/${e.id}`);
            if (editing === e.id) reset();
            await load();
          } catch (x) {
            setErr(x instanceof ApiError ? x.message : t.couldNotSave);
          }
        },
      },
    ]);

  return (
    <Screen scrollRef={scroll}>
      <BackBtn label={t.back} />
      <H1>{guru ? t.groupEvents : t.eventsForEveryone}</H1>
      <Sub>{guru ? t.groupEventsSub : t.eventsForEveryoneSub}</Sub>

      {(me?.role === 'ADMIN' || guru) && (
        <Card>
          <Text style={styles.cat}>{editing ? t.editEventTitle : t.newEvent}</Text>
          <Field label={t.eventTitle} value={title} onChangeText={setTitle} maxLength={80} placeholder="Ayyappa Weekly Pooja" />
          <DateField label={t.eventDate} value={date} onChange={setDate} min={todayLocal()} />
          <TimeField label={t.eventTime} value={time} onChange={setTime} />
          <Field label={t.eventVenue} value={venue} onChangeText={setVenue} maxLength={100} placeholder="Sri Ayyappa Temple" />
          <CityField label={t.eventCity} value={city} placeId={placeId} placeholder="Miyapur, Pithapuram…" onChange={(c, id) => { setCity(c); setPlaceId(id); }} />
          {!guru && <Sub>{t.eventCityHint}</Sub>}
          <ErrorText>{err}</ErrorText>
          <Btn title={editing ? t.saveChanges : t.addEvent} loading={busy} disabled={title.trim().length < 2 || !date || !time} onPress={save} />
          {!!editing && <Btn title={t.cancel} kind="ghost" onPress={reset} />}
        </Card>
      )}

      {list.length === 0 && <Sub>{t.noEvents}</Sub>}
      {list.map((e) => {
        return (
          <Card key={e.id}>
            <Text style={styles.title}>{e.title}</Text>
            <Sub>
              {e.startsAt ? formatEventTime(e.startsAt, e.allDay, t) : e.when || t.dateTbc}
            </Sub>
            <Sub>{eventWhere(e, t)}</Sub>
            <EventPulse event={e} onChange={(p) => setList((l) => l.map((x) => (x.id === p.id ? { ...x, ...p } : x)))} />
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Btn title={t.editEvent} kind="ghost" onPress={() => startEdit(e)} />
              </View>
              <View style={{ flex: 1 }}>
                <Btn title={t.deleteEvent} kind="danger" onPress={() => remove(e)} />
              </View>
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  cat: { color: C.saffron, fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  title: { color: C.ink, fontSize: 19, fontWeight: '600', lineHeight: 26 },
  row: { flexDirection: 'row', gap: 8 },
});
