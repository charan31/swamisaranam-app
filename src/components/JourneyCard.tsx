import { StageIcon } from './StageIcon';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useT } from '../i18n';
import { daysUntil, fromDay } from '../lib/dates';
import { type DeekshaView } from '../lib/profile';
import { swamyStage } from '../lib/swamy-stage';
import { C, SP } from '../lib/theme';
import { LiveDot } from './LiveDot';
import { Btn } from './ui';

const MANDALA = 41;

/**
 * My Ayyappa Journey on Profile, for a Swami with at least one Deeksha: the Swami's title and symbol in a gold
 * medallion, how many Deekshas are completed, and during a Deeksha its number, the day and how far
 * through the Mandala it is. The buttons are the same as before: open or start a Deeksha, Details and History.
 */
export function JourneyCard({ view }: { view: DeekshaView }) {
  const { t } = useT();
  const active = view.active;
  const completed = view.priorDeekshas + view.records.length;
  // The title shown is the current Deeksha's, or between Deekshas the one last earned.
  const n = active ? active.number : completed;
  const stage = swamyStage(n, t);

  const day = active?.dayNumber ?? 1;
  const total = active?.yatraDate ? Math.max(1, Math.round((fromDay(active.yatraDate).getTime() - fromDay(active.startDate).getTime()) / 864e5)) : MANDALA;
  const toYatra = active?.yatraDate ? daysUntil(active.yatraDate) : null;
  const pct = Math.min(100, Math.round((day / total) * 100));

  return (
    <View style={styles.card}>
      <LinearGradient colors={['rgba(212,173,85,0.18)', 'rgba(240,144,58,0.05)', 'rgba(0,0,0,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />

      <View style={styles.top}>
        <Text style={styles.cat}>{t.myJourney}</Text>
        {active ? (
          <View style={[styles.pill, styles.pillOn]}>
            <LiveDot />
            <Text style={[styles.pillText, { color: C.ok }]}>{t.dayN(day)}</Text>
          </View>
        ) : (
          <View style={styles.pill}>
            <Text style={styles.pillText}>{t.notInDeekshaNow}</Text>
          </View>
        )}
      </View>

      <View style={styles.hero} accessible accessibilityLabel={[stage.title, stage.symbol, t.deekshaN(n, '')].filter(Boolean).join(', ')}>
        <View style={styles.medal}>
          <StageIcon name={stage.icon} size={36} color={C.gold} />
          <View style={styles.medalNum}>
            <Text style={styles.medalNumText}>{n}</Text>
          </View>
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={styles.label}>{t.swamiTitle}</Text>
          <Text style={styles.title}>{stage.title}</Text>
          {!!stage.symbol && (
            <Text style={styles.symbol}>
              {t.symbolLabel}: {stage.symbol}
            </Text>
          )}
        </View>
      </View>

      <View style={styles.stats}>
        <View style={styles.stat}>
          <Text style={styles.statNum}>{completed}</Text>
          <Text style={styles.statLabel}>{t.deekshaCompleted}</Text>
        </View>
        {/* During a Deeksha, its number beside the completed count. Between Deekshas no "next" number is shown. */}
        {active && (
          <View style={styles.stat}>
            <Text style={styles.statNum}>{active.number}</Text>
            <Text style={styles.statLabel}>{t.currentDeekshaLabel}</Text>
          </View>
        )}
      </View>

      {active && (
        <View style={{ gap: 6 }}>
          <View style={styles.progressHead}>
            <Text style={styles.progressText}>{t.dayOfN(Math.min(day, total), total)}</Text>
            {toYatra != null && toYatra >= 0 && <Text style={styles.yatra}>{toYatra === 0 ? t.yatraToday : t.daysToYatra(toYatra)}</Text>}
          </View>
          <View style={styles.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={[styles.barFill, { width: `${pct}%` }]} />
          </View>
        </View>
      )}

      {active ? <Btn title={t.openDeeksha} onPress={() => router.push('/active-deeksha')} /> : <Btn title={t.startNewDeeksha} onPress={() => router.push('/start-deeksha')} />}
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Btn title={t.details} kind="ghost" onPress={() => router.push('/journey')} />
        </View>
        <View style={{ flex: 1 }}>
          <Btn title={t.history} kind="ghost" onPress={() => router.push('/deeksha-history')} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.card, borderColor: C.gold, borderWidth: 1, borderRadius: 20, padding: SP.lg, gap: SP.md, overflow: 'hidden' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SP.sm },
  cat: { color: C.saffron, fontSize: 13, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', flexShrink: 1 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: C.line },
  pillOn: { borderColor: 'rgba(111,192,138,0.45)', backgroundColor: 'rgba(111,192,138,0.1)' },
  pillText: { color: C.muted, fontSize: 13, fontWeight: '700' },

  hero: { flexDirection: 'row', alignItems: 'center', gap: SP.lg },
  medal: { width: 78, height: 78, borderRadius: 39, borderWidth: 2, borderColor: C.gold, backgroundColor: '#1a140b', alignItems: 'center', justifyContent: 'center' },
  medalNum: { position: 'absolute', right: -4, bottom: -4, minWidth: 26, height: 26, paddingHorizontal: 5, borderRadius: 13, backgroundColor: C.gold, borderWidth: 2, borderColor: C.card, alignItems: 'center', justifyContent: 'center' },
  medalNumText: { color: '#000', fontSize: 12, fontWeight: '800' },
  label: { color: C.muted, fontSize: 12, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' },
  title: { color: C.gold, fontSize: 24, fontWeight: '800', lineHeight: 30 },
  symbol: { color: C.ink, fontSize: 15, opacity: 0.85 },

  stats: { flexDirection: 'row', gap: SP.sm },
  stat: { flex: 1, borderRadius: 14, borderWidth: 1, borderColor: C.line, backgroundColor: 'rgba(0,0,0,0.35)', paddingVertical: SP.md, paddingHorizontal: SP.md, gap: 2 },
  statNum: { color: C.saffron, fontSize: 32, fontWeight: '800', lineHeight: 38, fontVariant: ['tabular-nums'] },
  statLabel: { color: C.muted, fontSize: 13, fontWeight: '600' },

  progressHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: SP.sm, flexWrap: 'wrap' },
  progressText: { color: C.ink, fontSize: 15, fontWeight: '700' },
  yatra: { color: C.gold, fontSize: 13, fontWeight: '600' },
  bar: { height: 8, borderRadius: 4, backgroundColor: C.line, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: C.saffron },

  row: { flexDirection: 'row', gap: SP.sm },
});
