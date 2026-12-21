import { StageBadge } from './StageBadge';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ApiError, api } from '../lib/api';
import { useT } from '../i18n';
import { daysUntil } from '../lib/dates';
import { fmtDay } from '../lib/profile';
import { Card, Check, ErrorText } from './ui';
import { LiveDot } from './LiveDot';
import { C, SP } from '../lib/theme';

/** The active Deeksha as GET /deeksha returns it. */
export type GuruTag = { id: string; name: string; code: string | null; from: string; to: string | null };
export type ActiveDeeksha = { id: string; number: number; title: string; startDate: string; yatraDate: string | null; dayNumber: number; niyamalu: string[]; guruTags: GuruTag[] };

/**
 * Shown on Home while a Deeksha is active: the day count and today's Niyamalu. Daily pooja (Ushahkala and Sandhyakala)
 * is tracked as Niyamalu only. Ticks are saved on the server at once, so the Guruswami (if the Swami shares it) sees the same.
 */
export function DeekshaCard({ deeksha, doneItems, onDoneItems, tagLink, openOnPress }: {
  deeksha: ActiveDeeksha;
  doneItems: string[];
  onDoneItems: (items: string[]) => void;
  /** Show a Tag a Guruswami link when none is tagged. Off on the Deeksha screen, which has its own tag card. */
  tagLink?: boolean;
  /** On Home: tapping the card opens the Active Deeksha screen. Ticks and the tag link still work on their own. */
  openOnPress?: boolean;
}) {
  const { t, practice } = useT();
  const [err, setErr] = useState('');

  const toggle = async (name: string) => {
    const before = doneItems;
    const next = before.includes(name) ? before.filter((x) => x !== name) : [...before, name];
    onDoneItems(next); // show it at once, put it back if the server refuses
    try {
      const r = await api<{ doneItems: string[] }>('PUT', '/niyamam/today', { doneItems: next });
      onDoneItems(r.doneItems);
      setErr('');
    } catch (e) {
      onDoneItems(before);
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    }
  };

  const names = deeksha.niyamalu;
  const done = names.filter((n) => doneItems.includes(n)).length;
  const toYatra = deeksha.yatraDate ? daysUntil(deeksha.yatraDate) : null;
  const started = fmtDay(deeksha.startDate, t);
  // The current tag is the one with no end date. Earlier tags stay in the Deeksha's history.
  const guru = (deeksha.guruTags ?? []).find((g) => !g.to);

  const open = () => router.push('/active-deeksha');
  const card = (
    <Card style={{ borderColor: C.gold }}>
      {/* On Home the header is the button screen readers use to open the Deeksha, so the ticks stay reachable. */}
      <View
        style={styles.head}
        {...(openOnPress ? { accessible: true, accessibilityRole: 'button' as const, accessibilityLabel: `${t.openDeeksha}, ${t.deekshaN(deeksha.number, '')}, ${t.dayN(deeksha.dayNumber)}`, onAccessibilityTap: open } : {})}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.live}>
            <LiveDot />
            <Text style={[styles.cat, { color: C.ok }]}>{t.activeDeeksha}</Text>
          </View>
          <Text style={styles.title}>{t.deekshaN(deeksha.number, '')}</Text>
          {toYatra != null && toYatra >= 0 && <Text style={styles.sub}>{toYatra === 0 ? t.yatraToday : t.daysToYatra(toYatra)}</Text>}
        </View>
        <View style={styles.day} accessible accessibilityLabel={t.dayN(deeksha.dayNumber)}>
          <Text style={styles.dayLabel}>{t.day}</Text>
          <Text style={styles.dayNum}>{deeksha.dayNumber}</Text>
        </View>
      </View>

      <StageBadge n={deeksha.number} titleOnly />

      <View style={styles.section}>
        <View style={styles.info}>
          <Ionicons name="calendar-outline" size={16} color={C.gold} accessibilityElementsHidden importantForAccessibility="no" />
          <Text style={styles.infoText}>{t.startedOn(started)}</Text>
        </View>
        <View style={styles.info}>
          <Ionicons name="person-outline" size={16} color={C.gold} accessibilityElementsHidden importantForAccessibility="no" />
          {guru ? (
            <Text style={styles.infoText}>
              {t.guruswami}: <Text style={styles.infoStrong}>{guru.name}</Text>
            </Text>
          ) : !tagLink ? (
            <Text style={[styles.infoText, { color: C.muted, flex: 1 }]}>{t.noGuruTagged}</Text>
          ) : null}
          {!guru && tagLink && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.tagGuru}
              hitSlop={8}
              onPress={() => router.push({ pathname: '/active-deeksha', params: { tag: '1' } })}
              style={styles.tagBtn}
            >
              <Ionicons name="add" size={16} color={C.saffron} accessibilityElementsHidden importantForAccessibility="no" />
              <Text style={styles.tagText}>{t.tagGuru}</Text>
            </Pressable>
          )}
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.rowBetween}>
          <View style={styles.titleRow}>
            <Ionicons name="checkbox-outline" size={18} color={C.gold} accessibilityElementsHidden importantForAccessibility="no" />
            <Text style={styles.sectionTitle}>{t.dailyChecklist}</Text>
          </View>
          <Text style={styles.sub}>{t.doneToday(done, names.length)}</Text>
        </View>
        <View style={styles.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={[styles.barFill, { width: `${names.length ? Math.round((done / names.length) * 100) : 0}%` }]} />
        </View>
        {names.map((n) => (
          <Check key={n} label={practice(n)} checked={doneItems.includes(n)} onToggle={() => toggle(n)} />
        ))}
      </View>

      <ErrorText>{err}</ErrorText>
    </Card>
  );
  if (!openOnPress) return card;
  // The whole card opens the Deeksha.
  return (
    <Pressable accessible={false} onPress={open} style={({ pressed }) => pressed && { opacity: 0.85 }}>
      {card}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tagBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: SP.md, borderRadius: 999, borderWidth: 1, borderColor: C.saffron },
  tagText: { color: C.saffron, fontSize: 14, fontWeight: '700' },
  head: { flexDirection: 'row', alignItems: 'center', gap: SP.md },
  live: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: -7 },
  cat: { color: C.saffron, fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  title: { color: C.ink, fontSize: 20, fontWeight: '700', lineHeight: 26 },
  sub: { color: C.muted, fontSize: 14 },
  day: { alignItems: 'center', justifyContent: 'center', minWidth: 72, paddingVertical: SP.sm, paddingHorizontal: SP.md, borderRadius: 16, backgroundColor: C.soft, borderWidth: 1, borderColor: C.gold },
  dayLabel: { color: C.gold, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  dayNum: { color: C.ink, fontSize: 28, fontWeight: '800', lineHeight: 34 },
  section: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: SP.sm, gap: 2 },
  sectionTitle: { color: C.ink, fontSize: 16, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bar: { height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden', marginVertical: SP.xs },
  barFill: { height: 6, borderRadius: 3, backgroundColor: C.saffron },
  info: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28 },
  infoText: { color: C.ink, fontSize: 15, flexShrink: 1 },
  infoStrong: { fontWeight: '700' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
