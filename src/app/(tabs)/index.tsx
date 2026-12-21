import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { ApiError, api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useT } from '../../i18n';
import { AppBar, APP_BAR_H } from '../../components/AppBar';
import { StageBadge } from '../../components/StageBadge';
import { Backdrop } from '../../components/Backdrop';
import { EventCategoryChip, EventInfo } from '../../components/EventInfo';
import { EventPulse } from '../../components/EventPulse';
import { DeekshaCard, type ActiveDeeksha } from '../../components/DeekshaCard';
import { Btn, Card, Chip, ErrorText, H1, Screen, Sub } from '../../components/ui';
import { C, SP } from '../../lib/theme';
import { dayMonth, daysUntil, eventWhereNear, formatEventTime, todayLocal, type Event } from '../../lib/dates';
import { nextOpening, openToday, upcomingDates } from '../../lib/sabarimala-calendar';
import { LiveDot } from '../../components/LiveDot';
import { SaranamCard } from '../../components/SaranamCard';

// From the server's daily content only the festival name is used; the Saranu Ghosha tile is built in.
type Today = { date: string; festival: string | null };

export default function Home() {
  const { me } = useAuth();
  const [data, setData] = useState<Today | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // The active Deeksha and today's progress on it. null = no active Deeksha.
  const [deeksha, setDeeksha] = useState<ActiveDeeksha | null>(null);
  // True once the server said there is no active Deeksha, so Home can offer to start one.
  const [noDeeksha, setNoDeeksha] = useState(false);
  const [nextN, setNextN] = useState(1);
  const [doneItems, setDoneItems] = useState<string[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const bgH = Math.round(winH * 0.5); // the picture covers the top half of the screen
  const spacer = Math.max(0, bgH - insets.top - SP.lg - APP_BAR_H - 72); // keeps the greeting on the lower part of the picture
  // Drives the ribbon behind the app name: none at the top of the page, frosted once it scrolls.
  const scrollY = useRef(new Animated.Value(0)).current;
  const { t } = useT();

  // One load at a time: the first-load effect and the focus effect can both fire on mount.
  const loading = useRef(false);
  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    setBusy(true);
    api<Event[]>('GET', '/community/events?limit=3').then(setEvents, () => {});
    try {
      const d = await api<Today>('GET', '/content/today');
      setData(d);
      setErr('');
      try {
        const g = await api<{ active: ActiveDeeksha | null; priorDeekshas: number; records: unknown[] }>('GET', '/deeksha');
        // The Deeksha the Swami would start next, for its title on the Start card.
        setNextN(g.priorDeekshas + g.records.length + 1);
        if (g.active) {
          setDoneItems((await api<{ doneItems: string[] }>('GET', '/niyamam/today')).doneItems);
        }
        setDeeksha(g.active);
        setNoDeeksha(!g.active);
      } catch {
        setDeeksha(null);
        setNoDeeksha(false);
      }
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.loadFailed);
    } finally {
      loading.current = false;
      setBusy(false);
    }
  }, [t.loadFailed]);
  // Right after sign-in the tabs replace the sign-in screen and Home can mount without a focus
  // event, so it also loads as soon as the signed-in person is known.
  useEffect(() => {
    if (me?.id) load();
  }, [me?.id, load]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const today = todayLocal();
  const nextDates = upcomingDates(today, 3);
  const openNow = openToday(today);
  const opensOn = openNow ? undefined : nextOpening(today);

  // Quick links as one list.
  const links: { key: string; icon: React.ComponentProps<typeof Ionicons>['name']; title: string; sub: string; go: () => void }[] = [
    { key: 'pooja', icon: 'flame-outline', title: t.dailyPooja, sub: t.dailyPoojaSub, go: () => router.push('/pooja') },
    { key: 'deeksha', icon: 'book-outline', title: t.deekshaRules, sub: t.deekshaSub, go: () => router.push('/deeksha') },
  ];
  const shortcuts = (
    <View key="shortcuts" style={styles.list}>
      {links.map((l, i) => (
        <Pressable
          key={l.key}
          accessibilityRole="button"
          accessibilityLabel={`${l.title}. ${l.sub}`}
          onPress={l.go}
          style={({ pressed }) => [styles.link, i > 0 && styles.rowLine, pressed && styles.rowPressed]}
        >
          <View style={styles.rowIcon}>
            <Ionicons name={l.icon} size={22} color={C.gold} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.shortTitle}>{l.title}</Text>
            <Text style={styles.shortSub}>{l.sub}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={C.muted} />
        </Pressable>
      ))}
    </View>
  );
  // While a Deeksha is active its card leads the page, then the shortcuts, then Today's Saranam.
  // Without one, Today's Saranam leads and the shortcuts follow it.
  const top = (
    <React.Fragment key="top">
      {deeksha && <DeekshaCard tagLink openOnPress deeksha={deeksha} doneItems={doneItems} onDoneItems={setDoneItems} />}
      {shortcuts}
    </React.Fragment>
  );
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* The bottom of the picture fades into the page, behind the welcome line. */}
      <Backdrop
        source={require('../../../assets/images/home-temple.jpg')}
        height={bgH}
        fadeFrom={0.45}
        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.45)', 'rgba(0,0,0,0.85)', C.bg]}
        locations={[0, 0.4, 0.75, 1]}
      />
    <Screen onRefresh={load} refreshing={busy} transparent scrollY={scrollY} top={APP_BAR_H}>
      <View style={{ height: spacer }} />
      <H1>{t.welcome}{me?.displayName ? `, ${me.displayName}` : ''}</H1>
      {!!data?.festival && <Chip text={data.festival} tone="gold" />}
      <ErrorText>{err}</ErrorText>
      {noDeeksha && me?.role !== 'ADMIN' && (
        <Card style={{ borderColor: C.gold }}>
          <Text style={styles.cat}>{t.deeksha}</Text>
          <Text style={styles.title}>{t.startDeekshaQ}</Text>
          <Sub>{t.startDeekshaHome}</Sub>
          <StageBadge n={nextN} label={t.nextDeeksha} />
          <Btn title={t.startDeeksha} onPress={() => router.push('/start-deeksha')} />
        </Card>
      )}
      {deeksha && top}
      <SaranamCard />
      {!deeksha && top}
      {/* The next Sabarimala dates, from the same built-in calendar as the Sabarimala Calendar page. */}
      <Pressable accessibilityRole="button" accessibilityLabel={`${t.sabarimalaCal}. ${t.fullCalendar}`} onPress={() => router.push('/sabarimala-calendar')}>
        {({ pressed }) => (
          <Card style={pressed ? { opacity: 0.85 } : undefined}>
            <Text style={styles.cat}>{t.sabarimalaCal}</Text>
            <Sub>{t.sabarimalaCalHome}</Sub>
            {openNow ? (
              <View style={styles.openRow}>
                <LiveDot />
                <Text style={styles.openText}>{t.openNow} · {t.cal.names[openNow.name]}</Text>
              </View>
            ) : (
              <View style={styles.openRow}>
                <LiveDot color={C.err} still />
                <Text style={[styles.openText, { color: C.err }]}>
                  {t.templeClosed}
                  {opensOn ? ` · ${t.opensIn(daysUntil(opensOn))}` : ''}
                </Text>
              </View>
            )}
            {nextDates.map((e) => {
              const n = daysUntil(e.start);
              return (
                <View key={`${e.start}-${e.name}`} style={styles.calRow}>
                  <Text style={styles.calDate}>{dayMonth(e.start, t)}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.calName}>{t.cal.names[e.name]}</Text>
                    {n <= 30 && <Text style={styles.src}>{t.inDays(n)}</Text>}
                  </View>
                </View>
              );
            })}
            <View style={styles.more}>
              <Text style={styles.moreText}>{t.fullCalendar}</Text>
              <Ionicons name="chevron-forward" size={16} color={C.saffron} />
            </View>
          </Card>
        )}
      </Pressable>
      {(events.length > 0 || me?.role === 'ADMIN') && (
        <Card>
          <Text style={styles.cat}>{t.upcomingEvents}</Text>
          {events.length === 0 && <Sub>{t.noEvents}</Sub>}
          {events.map((e) => (
            <View key={e.id} style={styles.evRow}>
              <EventCategoryChip event={e} />
              <Text style={styles.title}>{e.title}</Text>
              <Sub>{e.startsAt ? formatEventTime(e.startsAt, e.allDay, t) : e.when || t.dateTbc}</Sub>
              <Sub>{eventWhereNear(e, t)}</Sub>
              {e.by !== 'ADMIN' && !!e.guru && <Text style={styles.src}>{t.fromGuru(e.guru)}</Text>}
              <EventInfo event={e} compact />
              <EventPulse event={e} onChange={(p) => setEvents((list) => list.map((x) => (x.id === p.id ? { ...x, ...p } : x)))} />
            </View>
          ))}
          {me?.role === 'ADMIN' && <Btn title={t.manageEvents} kind="ghost" onPress={() => router.push('/manage-events')} />}
        </Card>
      )}
    </Screen>
      <AppBar scrollY={scrollY} />
    </View>
  );
}


const styles = StyleSheet.create({
  list: { borderRadius: 14, borderWidth: 1, borderColor: C.gold, backgroundColor: C.card, overflow: 'hidden' },
  link: { flexDirection: 'row', alignItems: 'center', gap: SP.md, minHeight: 64, paddingHorizontal: SP.md, paddingVertical: SP.sm },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  rowPressed: { backgroundColor: C.soft },
  rowIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  shortTitle: { color: C.ink, fontSize: 17, fontWeight: '700' },
  shortSub: { color: C.muted, fontSize: 14, marginTop: 2 },
  cat: { color: C.saffron, fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  title: { color: C.ink, fontSize: 19, fontWeight: '600', lineHeight: 26 },
  src: { color: C.muted, fontSize: 13 },
  evRow: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: SP.sm, gap: 2 },
  calRow: { flexDirection: 'row', alignItems: 'center', gap: SP.md, minHeight: 44, borderTopWidth: 1, borderTopColor: C.line, paddingTop: SP.sm },
  calDate: { color: C.gold, fontSize: 15, fontWeight: '700', minWidth: 64 },
  calName: { color: C.ink, fontSize: 17, lineHeight: 24 },
  openRow: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: -7 },
  openText: { flex: 1, color: C.ok, fontSize: 15, fontWeight: '700' },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, borderTopWidth: 1, borderTopColor: C.line, paddingTop: SP.sm },
  moreText: { color: C.saffron, fontSize: 15, fontWeight: '600' },
});
