import { useCallback, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ApiError, api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useT } from '../../i18n';
import { dayMonth, eventWhere, eventWhereNear, formatEventTime, type Event } from '../../lib/dates';
import { EventPulse } from '../../components/EventPulse';
import { AdminPortal } from '../../components/AdminPortal';
import { Card, Check, Chip, ErrorText, H1, Screen, Sub } from '../../components/ui';
import { C, SP } from '../../lib/theme';

/** A Guruswami's Irumudi checklist as GET /community/irumudi gives it, with this Swami's ticks. */
type Irumudi = { guru: { code: string; name: string }; note: string; updatedAt: string; items: { id: string; text: string; done: boolean }[] };

export default function CommunityTab() {
  const { me } = useAuth();
  // An administrator's tab is the admin portal.
  if (me?.role === 'ADMIN') return <AdminPortal />;
  return <Community />;
}

/**
 * Upcoming events (admin events for everyone, plus the Guruswami's own for linked Swamis) and the Irumudi
 * checklist the Swami's Guruswami shared. There is no chat: sharing goes out through the phone's share sheet.
 */
function Community() {
  const { t } = useT();
  const [events, setEvents] = useState<Event[]>([]);
  const [lists, setLists] = useState<Irumudi[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const [ev, ir] = await Promise.all([
        api<Event[]>('GET', '/community/events?limit=50'),
        // Only a Swami gets a checklist; for anyone else this finds none.
        api<Irumudi[]>('GET', '/community/irumudi').catch(() => [] as Irumudi[]),
      ]);
      setEvents(ev);
      setLists(ir);
      setErr('');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotLoad);
    } finally {
      setBusy(false);
      setLoaded(true);
    }
  }, [t.couldNotLoad]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const when = (e: Event) => (e.startsAt ? formatEventTime(e.startsAt, e.allDay, t) : e.when || t.dateTbc);
  const shareEvent = (e: Event) => {
    Share.share({ message: [e.title, when(e), eventWhere(e, t), t.footer].join('\n') }).catch(() => {});
  };
  const shareList = (l: Irumudi) => {
    const head = t.irumudiFrom(l.guru.name, t.irumudiChecklist);
    const lines = [head, ...(l.note ? [l.note] : []), ...l.items.map((i) => `- ${i.text}`), '', t.footer];
    Share.share({ message: lines.join('\n') }).catch(() => {});
  };

  const tick = async (list: number, item: string, done: boolean) => {
    const set = (v: boolean) =>
      setLists((ls) => ls.map((l, i) => (i !== list ? l : { ...l, items: l.items.map((x) => (x.id === item ? { ...x, done: v } : x)) })));
    set(done); // show it at once, put it back if the server refuses
    try {
      await api('PUT', `/community/irumudi/items/${item}/tick`, { done });
      setErr('');
    } catch (e) {
      set(!done);
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    }
  };

  return (
    <Screen onRefresh={load} refreshing={busy}>
      <H1>{t.tabCommunity}</H1>
      <Sub>{t.communitySub}</Sub>
      <ErrorText>{err}</ErrorText>

      {lists.map((l, li) => {
        const done = l.items.filter((x) => x.done).length;
        return (
          <Card key={l.guru.code ?? li}>
            <Text style={styles.cat}>{t.fromYourGuru}</Text>
            <View style={styles.rowBetween}>
              <Text style={styles.title}>{t.irumudiChecklist}</Text>
              <Chip text={l.guru.name} tone="gold" />
            </View>
            <Sub>{t.sharedOn(dayMonth(String(l.updatedAt).slice(0, 10), t), done, l.items.length)}</Sub>
            {!!l.note && <Text style={styles.body}>{l.note}</Text>}
            <View style={styles.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={[styles.barFill, { width: `${l.items.length ? Math.round((done / l.items.length) * 100) : 0}%` }]} />
            </View>
            {l.items.map((x) => (
              <Check key={x.id} label={x.text} checked={x.done} onToggle={() => tick(li, x.id, !x.done)} />
            ))}
            <View style={styles.rowBetween}>
              <Text style={[styles.small, { flex: 1 }]}>{t.irumudiPrivacy}</Text>
              <ShareIcon label={t.share} onPress={() => shareList(l)} />
            </View>
          </Card>
        );
      })}

      <Text accessibilityRole="header" style={styles.section}>
        {t.upcomingEvents}
      </Text>
      {loaded && events.length === 0 && (
        <Card>
          <Sub>{t.noEvents}</Sub>
        </Card>
      )}
      {events.map((e) => (
        <Card key={e.id}>
          <Text style={styles.title}>{e.title}</Text>
          <View style={styles.meta}>
            <Ionicons name="calendar-outline" size={16} color={C.gold} accessibilityElementsHidden importantForAccessibility="no" />
            <Sub style={{ flex: 1 }}>{when(e)}</Sub>
          </View>
          <View style={styles.meta}>
            <Ionicons name="location-outline" size={16} color={C.gold} accessibilityElementsHidden importantForAccessibility="no" />
            <Sub style={{ flex: 1 }}>{eventWhereNear(e, t)}</Sub>
          </View>
          {e.by === 'GURU' && !!e.guru && <Text style={styles.small}>{t.fromGuru(e.guru)}</Text>}
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <EventPulse event={e} onChange={(p) => setEvents((list) => list.map((x) => (x.id === p.id ? { ...x, ...p } : x)))} />
            </View>
            <ShareIcon label={t.share} onPress={() => shareEvent(e)} />
          </View>
        </Card>
      ))}
    </Screen>
  );
}

function ShareIcon({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={styles.share}>
      <Ionicons name={Platform.OS === 'ios' ? 'share-outline' : 'share-social-outline'} size={22} color={C.saffron} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cat: { color: C.saffron, fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  section: { color: C.muted, fontSize: 13, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginTop: SP.sm },
  title: { color: C.ink, fontSize: 18, fontWeight: '700', lineHeight: 24, flexShrink: 1 },
  body: { color: C.ink, fontSize: 15, lineHeight: 22 },
  small: { color: C.muted, fontSize: 13, lineHeight: 18 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SP.sm },
  bar: { height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden', marginVertical: SP.xs },
  barFill: { height: 6, borderRadius: 3, backgroundColor: C.saffron },
  share: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
});
