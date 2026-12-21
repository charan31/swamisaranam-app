import { useCallback, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ApiError, api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useT } from '../../i18n';
import { dayMonth, eventWhere, formatEventTime, type Event, type EventCategory } from '../../lib/dates';
import { EventPulse } from '../../components/EventPulse';
import { EventHeader } from '../../components/EventInfo';
import { EventFacts, EventLinks } from '../../components/EventFacts';
import { EVENT_CATEGORIES, categoryName } from '../../lib/event-meta';
import { AdminPortal } from '../../components/AdminPortal';
import { Card, Check, Chip, ErrorText, H1, Screen, Sub } from '../../components/ui';
import { C, SP } from '../../lib/theme';

/** A Guruswami's Irumudi checklist as GET /community/irumudi gives it, with this Swami's ticks. */
/** The event filter chips: everything, or one category. */
type Filter = 'all' | EventCategory;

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
  const { me } = useAuth();
  const [events, setEvents] = useState<Event[]>([]);
  const [lists, setLists] = useState<Irumudi[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const shown = events.filter((e) => filter === 'all' || e.category === filter);
  // Only the categories some event has, so a chip never leads to an empty list.
  const filters: Filter[] = ['all', ...EVENT_CATEGORIES.map((c) => c.id).filter((id) => events.some((e) => e.category === id))];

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
    Share.share({ message: [e.category ? `${categoryName(e.category, t)}: ${e.title}` : e.title, when(e), eventWhere(e, t), e.mapsUrl, t.footer].filter(Boolean).join('\n') }).catch(() => {});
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

      <View style={styles.rowBetween}>
        <Text accessibilityRole="header" style={styles.section}>
          {t.upcomingEvents}
        </Text>
        {/* A Swami posts and manages their own events on the same screen a Guru Swamy uses. */}
        {me?.role === 'SWAMI' && (
          <Pressable accessibilityRole="button" onPress={() => router.push('/manage-events')} hitSlop={6} style={({ pressed }) => [styles.post, pressed && { opacity: 0.8 }]}>
            <Ionicons name="add" size={18} color={C.gold} />
            <Text style={styles.postText}>{t.postEvent}</Text>
          </Pressable>
        )}
      </View>
      {events.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: SP.sm, paddingHorizontal: SP.lg }}
          style={{ marginHorizontal: -SP.lg, flexGrow: 0 }}
          accessibilityRole="tablist"
        >
          {filters.map((f) => {
            const on = f === filter;
            const cat = EVENT_CATEGORIES.find((c) => c.id === f);
            const label = f === 'all' ? t.allDates : categoryName(f, t);
            return (
              <Pressable key={f} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setFilter(f)} style={[styles.fChip, on && styles.fChipOn]}>
                {!!cat && <MaterialCommunityIcons name={cat.icon} size={16} color={on ? '#000' : C.saffron} />}
                <Text style={[styles.fChipText, on && { color: '#000' }]}>{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      {loaded && shown.length === 0 && (
        <Card>
          <Sub>{events.length === 0 ? t.noEvents : t.evNoMatch}</Sub>
        </Card>
      )}
      {shown.map((e) => (
        <Card key={e.id}>
          <EventHeader event={e} near host />
          <EventFacts event={e} postedBy={e.by !== 'ADMIN' ? e.guru : null} />
          <View style={[styles.rowBetween, styles.foot]}>
            <View style={{ flex: 1 }}>
              <EventPulse event={e} onChange={(p) => setEvents((list) => list.map((x) => (x.id === p.id ? { ...x, ...p } : x)))} />
            </View>
            <EventLinks event={e} />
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
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SP.sm },
  bar: { height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden', marginVertical: SP.xs },
  barFill: { height: 6, borderRadius: 3, backgroundColor: C.saffron },
  post: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: SP.md, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(212,173,85,0.6)', backgroundColor: 'rgba(212,173,85,0.12)', marginTop: SP.sm },
  postText: { color: C.gold, fontSize: 14, fontWeight: '700' },
  fChip: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: SP.md, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  fChipOn: { backgroundColor: C.gold, borderColor: C.gold },
  fChipText: { color: C.ink, fontSize: 14, fontWeight: '600' },
  foot: { paddingTop: SP.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  share: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
});
