import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Animated, ImageBackground, Platform, Pressable, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { ApiError, api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useT } from '../../i18n';
import { AppBar, APP_BAR_H } from '../../components/AppBar';
import { Backdrop } from '../../components/Backdrop';
import { EventPulse } from '../../components/EventPulse';
import { DeekshaCard, type ActiveDeeksha } from '../../components/DeekshaCard';
import { Btn, Card, Chip, ErrorText, H1, Screen, Sub } from '../../components/ui';
import { C, SP } from '../../lib/theme';
import { dayMonth, eventWhereNear, formatEventTime, type Event } from '../../lib/dates';

type Item = { id: string; category: string; titleTe: string; titleEn: string; textTe: string; textEn: string; transliteration: string; meaningTe: string; source: string };
type Today = { date: string; festival: string | null; items: Record<string, Item | null> };
/** A date in the Sabarimala Ayyappa temple calendar. Entered by an administrator. */
type CalDay = { day: string; name: string; nameTe: string };

const ORDER = ['SARANAM', 'STORY'];

export default function Home() {
  const { me, signOut } = useAuth();
  const [data, setData] = useState<Today | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // The active Deeksha and today's progress on it. null = no active Deeksha.
  const [deeksha, setDeeksha] = useState<ActiveDeeksha | null>(null);
  // True once the server said there is no active Deeksha, so Home can offer to start one.
  const [noDeeksha, setNoDeeksha] = useState(false);
  const [doneItems, setDoneItems] = useState<string[]>([]);
  const [poojaDone, setPoojaDone] = useState(false);
  const [cal, setCal] = useState<CalDay[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const bgH = Math.round(winH * 0.5); // the picture covers the top half of the screen
  const spacer = Math.max(0, bgH - insets.top - SP.lg - APP_BAR_H - 72); // keeps the greeting on the lower part of the picture
  // Drives the ribbon behind the app name: none at the top of the page, frosted once it scrolls.
  const scrollY = useRef(new Animated.Value(0)).current;
  const { t, te } = useT();

  // One load at a time: the first-load effect and the focus effect can both fire on mount.
  const loading = useRef(false);
  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    setBusy(true);
    // The calendar loads on its own, so a failure there never hides today's content.
    api<CalDay[]>('GET', '/calendar/upcoming').then(setCal, () => {});
    api<Event[]>('GET', '/community/events?limit=3').then(setEvents, () => {});
    try {
      const d = await api<Today>('GET', '/content/today');
      setData(d);
      setErr('');
      try {
        const g = await api<{ active: ActiveDeeksha | null }>('GET', '/deeksha');
        if (g.active) {
          const [n, p] = await Promise.all([api<{ doneItems: string[] }>('GET', '/niyamam/today'), api<{ done: boolean }>('GET', '/pooja/today')]);
          setDoneItems(n.doneItems);
          setPoojaDone(p.done);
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

  const items = data ? ORDER.map((k) => data.items[k]).filter((x): x is Item => !!x) : [];

  // Quick links as one list.
  const links: { key: string; icon: React.ComponentProps<typeof Ionicons>['name']; title: string; sub: string; go: () => void }[] = [
    { key: 'pooja', icon: 'flame-outline', title: t.dailyPooja, sub: t.dailyPoojaSub, go: () => router.push('/pooja') },
    { key: 'deeksha', icon: 'book-outline', title: t.deekshaRules, sub: t.deekshaSub, go: () => router.push('/deeksha') },
    { key: 'sabarimala', icon: 'calendar-outline', title: t.sabarimalaCal, sub: t.sabarimalaCalHome, go: () => router.push('/sabarimala-calendar') },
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
      {deeksha && <DeekshaCard tagLink deeksha={deeksha} doneItems={doneItems} poojaDone={poojaDone} onDoneItems={setDoneItems} onPoojaDone={() => setPoojaDone(true)} />}
      {shortcuts}
    </React.Fragment>
  );
  const hasHero = items.some((x) => x.category === 'SARANAM');
  const card = (it: Item, i: number) => (
    <React.Fragment key={it.id}>
      <ContentCard item={it} hero={it.category === 'SARANAM'} te={te} first={i === 0} />
      {it.category === 'SARANAM' && !deeksha && top}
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
      {data && items.length === 0 && (
        <Card>
          <Sub>{t.noContent}</Sub>
        </Card>
      )}
      {noDeeksha && me?.role !== 'ADMIN' && (
        <Card style={{ borderColor: C.gold }}>
          <Text style={styles.cat}>{t.deeksha}</Text>
          <Text style={styles.title}>{t.startDeekshaQ}</Text>
          <Sub>{t.startDeekshaHome}</Sub>
          <Btn title={t.startDeeksha} onPress={() => router.push('/start-deeksha')} />
        </Card>
      )}
      {(deeksha ? true : !hasHero && (!!data || !!err)) && top}
      {items.filter((it) => it.category !== 'STORY').map(card)}
      {cal.length > 0 && (
        <Card>
          <Text style={styles.cat}>{t.calendar}</Text>
          <Sub>{t.calendarSub}</Sub>
          {cal.map((f) => (
            <View key={f.day} style={styles.calRow}>
              <Text style={styles.calDate}>{dayMonth(f.day, t)}</Text>
              <Text style={styles.calName}>{te ? f.nameTe || f.name : f.name}</Text>
            </View>
          ))}
        </Card>
      )}
      {(events.length > 0 || me?.role === 'ADMIN') && (
        <Card>
          <Text style={styles.cat}>{t.upcomingEvents}</Text>
          {events.length === 0 && <Sub>{t.noEvents}</Sub>}
          {events.map((e) => (
            <View key={e.id} style={styles.evRow}>
              <Text style={styles.title}>{e.title}</Text>
              <Sub>{e.startsAt ? formatEventTime(e.startsAt, e.allDay, t) : e.when || t.dateTbc}</Sub>
              <Sub>{eventWhereNear(e, t)}</Sub>
              {e.by === 'GURU' && !!e.guru && <Text style={styles.src}>{t.fromGuru(e.guru)}</Text>}
              <EventPulse event={e} onChange={(p) => setEvents((list) => list.map((x) => (x.id === p.id ? { ...x, ...p } : x)))} />
            </View>
          ))}
          {me?.role === 'ADMIN' && <Btn title={t.manageEvents} kind="ghost" onPress={() => router.push('/manage-events')} />}
        </Card>
      )}
      {/* The story sits at the bottom, below the calendar and events. */}
      {items.filter((it) => it.category === 'STORY').map(card)}
      <Card>
        <Text style={styles.cat}>{t.account}</Text>
        <Text style={styles.title}>{me?.displayName}{me?.city ? ` · ${me.city}` : ''}</Text>
        <Sub>{me?.phone}{me?.role && me.role !== 'SWAMI' ? ` · ${me.role === 'ADMIN' ? t.administrator : t.guruswami}` : ''}</Sub>
        <Btn title={t.signOut} kind="ghost" onPress={() => Alert.alert(t.signOutTitle, t.signOutBody, [{ text: t.cancel, style: 'cancel' }, { text: t.signOut, style: 'destructive', onPress: () => signOut() }])} />
      </Card>
    </Screen>
      <AppBar scrollY={scrollY} />
    </View>
  );
}

function ContentCard({ item, hero, te }: { item: Item; hero: boolean; te: boolean; first: boolean }) {
  const { t } = useT();
  const LABEL: Record<string, string> = { SARANAM: t.saranam, STORY: t.story };
  const [open, setOpen] = useState(hero);
  const title = (te ? item.titleTe || item.titleEn : item.titleEn || item.titleTe) || '';
  const text = (te ? item.textTe || item.textEn : item.textEn || item.textTe) || '';
  const [counted, setCounted] = useState(false);

  const expand = () => {
    setOpen((o) => !o);
    if (!counted) {
      setCounted(true);
      api('POST', `/content/${item.id}/engage`, { kind: 'READ' }).catch(() => {});
    }
  };
  const share = async () => {
    try {
      const r = await Share.share({ message: [title, text].filter(Boolean).join('\n\n') });
      if (r.action === Share.sharedAction) api('POST', `/content/${item.id}/engage`, { kind: 'SHARE' }).catch(() => {});
    } catch {}
  };

  return (
    <Card style={hero ? { borderColor: C.gold, backgroundColor: C.soft, overflow: 'hidden' } : undefined}>
      {hero && (
        <ImageBackground source={require('../../../assets/images/padinettampadi.jpg')} resizeMode="cover" style={StyleSheet.absoluteFill} imageStyle={{ opacity: 0.55 }}>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)' }]} />
        </ImageBackground>
      )}
      <Text style={styles.cat}>{LABEL[item.category] ?? item.category}</Text>
      {!!title && <Text style={hero ? styles.heroTitle : styles.title}>{title}</Text>}
      {open ? (
        <>
          <Text style={styles.body}>{text}</Text>
          {/* Only the chosen language: no transliteration or second-language text alongside it. */}
          {te && !!item.meaningTe && <Text style={styles.sub}>{item.meaningTe}</Text>}
        </>
      ) : (
        <Text style={styles.body} numberOfLines={2}>
          {text}
        </Text>
      )}
      <View style={styles.row}>
        {!hero && (
          <Pressable accessibilityRole="button" onPress={expand} style={styles.act}>
            <Text style={styles.actText}>{open ? t.showLess : t.read}</Text>
          </Pressable>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel={t.share} onPress={share} style={[styles.act, styles.iconAct]} hitSlop={4}>
          <Ionicons name={Platform.OS === 'ios' ? 'share-outline' : 'share-social-outline'} size={22} color={C.saffron} />
        </Pressable>
      </View>
    </Card>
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
  heroTitle: { color: C.ink, fontSize: 24, fontWeight: '700', lineHeight: 32 },
  title: { color: C.ink, fontSize: 19, fontWeight: '600', lineHeight: 26 },
  body: { color: C.ink, fontSize: 17, lineHeight: 28 },
  sub: { color: C.muted, fontSize: 15, lineHeight: 24 },
  src: { color: C.muted, fontSize: 13 },
  row: { flexDirection: 'row', gap: SP.sm, marginTop: SP.xs },
  evRow: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: SP.sm, gap: 2 },
  calRow: { flexDirection: 'row', alignItems: 'center', gap: SP.md, minHeight: 44, borderTopWidth: 1, borderTopColor: C.line, paddingTop: SP.sm },
  calDate: { color: C.gold, fontSize: 15, fontWeight: '700', minWidth: 64 },
  calName: { color: C.ink, fontSize: 17, lineHeight: 24, flex: 1 },
  act: { minHeight: 44, paddingHorizontal: SP.md, justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: C.line },
  actText: { color: C.saffron, fontSize: 15, fontWeight: '600' },
  iconAct: { width: 44, paddingHorizontal: 0, alignItems: 'center' },
});
