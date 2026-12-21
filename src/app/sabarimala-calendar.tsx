import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Btn, Card, H1, Screen, Sub } from '../components/ui';
import { C, SP } from '../lib/theme';
import { useT } from '../i18n';
import { fromDay, todayLocal, daysUntil } from '../lib/dates';
import { CAL_SEASON, SABARIMALA_CALENDAR, type CalEntry, type CalKind, type Crowd } from '../lib/sabarimala-calendar';

const CROWD_COLOR: Record<Crowd, string> = { quiet: C.ok, moderate: C.gold, high: C.warn, extreme: C.err };
const KINDS: (CalKind | 'all')[] = ['all', 'mandala', 'makaravilakku', 'vishu', 'monthly', 'special'];
const SITE = 'https://sabarimalaonline.org';

/** Sabarimala temple opening dates for the season: open now, coming up, and (on request) past dates. */
export default function SabarimalaCalendar() {
  const { t } = useT();
  const [kind, setKind] = useState<CalKind | 'all'>('all');
  const [showPast, setShowPast] = useState(false);
  const today = todayLocal();
  const day = (s: string) => {
    const d = fromDay(s);
    return `${t.weekdays[d.getDay()]}, ${d.getDate()} ${t.months[d.getMonth()]}`;
  };
  const length = (e: CalEntry) => Math.round((fromDay(e.end).getTime() - fromDay(e.start).getTime()) / 864e5) + 1;

  const list = SABARIMALA_CALENDAR.filter((e) => kind === 'all' || e.kind === kind);
  const now = list.filter((e) => e.start <= today && e.end >= today);
  const next = list.filter((e) => e.start > today);
  const past = list.filter((e) => e.end < today);
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/'));

  const row = (e: CalEntry, state: 'now' | 'next' | 'past') => {
    const d = fromDay(e.start);
    const n = length(e);
    const until = daysUntil(e.start);
    return (
      <Card key={`${e.start}-${e.name}`} style={state === 'now' ? { borderColor: C.ok } : state === 'past' ? { opacity: 0.55 } : undefined}>
        <View style={styles.row}>
          <View style={[styles.date, state === 'now' && { borderColor: C.ok }]}>
            <Text style={styles.dateNum}>{d.getDate()}</Text>
            <Text style={styles.dateMon}>{t.months[d.getMonth()]}</Text>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            {state === 'now' && <Text style={styles.openNow}>{t.openNow}</Text>}
            <Text style={styles.title}>{t.cal.names[e.name]}</Text>
            <Text style={styles.when}>
              {n === 1 ? day(e.start) : `${day(e.start)} – ${day(e.end)} · ${t.daysN(n)}`}
            </Text>
            {e.note && <Text style={styles.note}>{t.cal.notes[e.note]}</Text>}
            <View style={styles.tags}>
              <Text style={styles.kind}>{t.cal.kinds[e.kind]}</Text>
              <View style={styles.crowd}>
                <Ionicons name="people-outline" size={14} color={CROWD_COLOR[e.crowd]} />
                <Text style={[styles.crowdText, { color: CROWD_COLOR[e.crowd] }]}>{t.cal.crowds[e.crowd]}</Text>
              </View>
            </View>
            {state === 'next' && until <= 30 && <Text style={styles.soon}>{t.startsIn(until)}</Text>}
          </View>
        </View>
      </Card>
    );
  };

  return (
    <Screen>
      <Pressable accessibilityRole="button" accessibilityLabel={t.goBackLabel} onPress={back} hitSlop={8} style={styles.back}>
        <Text style={styles.backText}>{t.goBack}</Text>
      </Pressable>
      <H1>{t.sabarimalaCal}</H1>
      <Sub>{t.sabarimalaCalSub(CAL_SEASON)}</Sub>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SP.sm, paddingHorizontal: SP.lg }} style={{ marginHorizontal: -SP.lg }} accessibilityRole="tablist">
        {KINDS.map((k) => {
          const on = k === kind;
          return (
            <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setKind(k)} style={[styles.chip, on && styles.chipOn]}>
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{k === 'all' ? t.allDates : t.cal.kinds[k]}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {now.length > 0 && <Text style={styles.section}>{t.openNow}</Text>}
      {now.map((e) => row(e, 'now'))}
      {next.length > 0 && <Text style={styles.section}>{t.comingUp}</Text>}
      {next.map((e) => row(e, 'next'))}
      {now.length === 0 && next.length === 0 && <Sub>{t.noUpcomingDates}</Sub>}

      {past.length > 0 && (
        <Pressable accessibilityRole="button" onPress={() => setShowPast((v) => !v)} style={styles.pastBtn}>
          <Text style={styles.pastText}>{showPast ? t.hidePastDates : t.showPastDates(past.length)}</Text>
          <Ionicons name={showPast ? 'chevron-up' : 'chevron-down'} size={18} color={C.saffron} />
        </Pressable>
      )}
      {showPast && past.map((e) => row(e, 'past'))}

      <Card>
        <View style={styles.row}>
          <Ionicons name="information-circle-outline" size={22} color={C.gold} />
          <Text style={[styles.note, { flex: 1, fontStyle: 'normal' }]}>{t.calNote}</Text>
        </View>
        <Btn title={t.openSabarimalaSite} kind="ghost" onPress={() => Linking.openURL(SITE)} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingRight: SP.md },
  backText: { color: C.saffron, fontSize: 17, fontWeight: '600' },
  chip: { minHeight: 40, paddingHorizontal: SP.md, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, justifyContent: 'center' },
  chipOn: { backgroundColor: C.gold, borderColor: C.gold },
  chipText: { color: C.ink, fontSize: 14, fontWeight: '600' },
  chipTextOn: { color: '#000' },
  section: { color: C.muted, fontSize: 13, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginTop: SP.sm },
  row: { flexDirection: 'row', gap: SP.md, alignItems: 'flex-start' },
  date: { width: 56, paddingVertical: SP.sm, borderRadius: 12, borderWidth: 1, borderColor: C.gold, backgroundColor: C.soft, alignItems: 'center' },
  dateNum: { color: C.ink, fontSize: 22, fontWeight: '700' },
  dateMon: { color: C.gold, fontSize: 13, fontWeight: '600' },
  openNow: { color: C.ok, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  title: { color: C.ink, fontSize: 17, fontWeight: '700', lineHeight: 23 },
  when: { color: C.ink, fontSize: 15 },
  note: { color: C.muted, fontSize: 14, lineHeight: 20, fontStyle: 'italic' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SP.sm, marginTop: 2 },
  kind: { color: C.gold, fontSize: 12, fontWeight: '700', borderWidth: 1, borderColor: C.gold, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  crowd: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  crowdText: { fontSize: 12, fontWeight: '600' },
  soon: { color: C.saffron, fontSize: 13, fontWeight: '600' },
  pastBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SP.xs, minHeight: 44 },
  pastText: { color: C.saffron, fontSize: 15, fontWeight: '600' },
});
