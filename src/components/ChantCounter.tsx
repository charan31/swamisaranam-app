import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useT } from '../i18n';
import { todayLocal } from '../lib/dates';
import { C, SP } from '../lib/theme';

const KEY = 'ss_chant';
const MALA = 108;

/**
 * Today's chant count: kept on the phone for the day and started again the next day. Each tap is felt in the hand,
 * lightly, and more strongly at every 108. Used by the Saranu Ghosha card, which moves to the next Saranam on each tap.
 */
export function useChantCount() {
  const { t } = useT();
  const [count, setCount] = useState(0);
  const day = useRef(todayLocal());
  const save = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        const s = raw ? (JSON.parse(raw) as { day: string; count: number }) : null;
        if (s?.day === day.current && Number.isFinite(s.count)) setCount(s.count);
      })
      .catch(() => {});
    return () => {
      if (save.current) clearTimeout(save.current);
    };
  }, []);

  // Written shortly after the last tap, not on every tap.
  const store = (n: number) => {
    if (save.current) clearTimeout(save.current);
    save.current = setTimeout(() => AsyncStorage.setItem(KEY, JSON.stringify({ day: day.current, count: n })).catch(() => {}), 400);
  };

  const tap = () => {
    // A new day since the screen opened: start from zero.
    const today = todayLocal();
    const base = today === day.current ? count : 0;
    day.current = today;
    const n = base + 1;
    setCount(n);
    store(n);
    if (n % MALA === 0) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  const reset = () =>
    Alert.alert(t.chantResetQ, undefined, [
      { text: t.cancel, style: 'cancel' },
      { text: t.chantReset, style: 'destructive', onPress: () => { setCount(0); store(0); } },
    ]);

  return { count, tap, reset };
}

/** A japa mala on the phone: the round button counts one chant per tap, up to 108, then starts the next mala. */
export function ChantCounter({ count, onTap, onReset }: { count: number; onTap: () => void; onReset: () => void }) {
  const { t } = useT();
  const malas = Math.floor(count / MALA);
  // Right after a full mala, show 108 and "complete" until the next tap.
  const justDone = count > 0 && count % MALA === 0;
  const inMala = justDone ? MALA : count % MALA;

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{t.chantTitle}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t.chantTap}. ${inMala} / ${MALA}`}
        accessibilityHint={malas ? t.chantRounds(malas) : undefined}
        onPress={onTap}
        style={({ pressed }) => [styles.bead, justDone && styles.beadDone, pressed && styles.beadPressed]}
      >
        <Text style={styles.count}>{inMala}</Text>
        <Text style={styles.of}>/ {MALA}</Text>
      </Pressable>
      <View style={styles.track} importantForAccessibility="no-hide-descendants">
        <View style={[styles.fill, { width: `${(inMala / MALA) * 100}%` }]} />
      </View>
      {justDone ? (
        <View style={styles.doneRow}>
          {/* An icon, not the 🙏 emoji, which the app's fonts do not draw. */}
          <MaterialCommunityIcons name="hands-pray" size={18} color={C.gold} />
          <Text style={[styles.hint, { color: C.gold, fontWeight: '700' }]}>{t.chantDone}</Text>
        </View>
      ) : (
        <Text style={styles.hint}>{t.chantTap}</Text>
      )}
      {(malas > 0 || count > 0) && (
        <View style={styles.footer}>
          <Text style={styles.malas}>{malas > 0 ? t.chantRounds(malas) : ' '}</Text>
          <Pressable accessibilityRole="button" onPress={onReset} hitSlop={8} style={styles.reset}>
            <Text style={styles.resetText}>{t.chantReset}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: SP.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, paddingTop: SP.md, marginTop: SP.xs },
  label: { alignSelf: 'flex-start', color: C.saffron, fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  bead: { width: 132, height: 132, borderRadius: 66, borderWidth: 3, borderColor: C.saffron, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  beadDone: { borderColor: C.gold, backgroundColor: 'rgba(212,173,85,0.18)' },
  beadPressed: { transform: [{ scale: 0.95 }], backgroundColor: 'rgba(240,144,58,0.2)' },
  count: { color: C.ink, fontSize: 44, fontWeight: '800', fontVariant: ['tabular-nums'] },
  of: { color: C.muted, fontSize: 14, marginTop: -4 },
  track: { width: '70%', height: 4, borderRadius: 2, backgroundColor: C.line, overflow: 'hidden' },
  fill: { height: 4, backgroundColor: C.saffron },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hint: { color: C.muted, fontSize: 14 },
  footer: { flexDirection: 'row', alignSelf: 'stretch', alignItems: 'center', justifyContent: 'space-between' },
  malas: { color: C.gold, fontSize: 14, fontWeight: '600' },
  reset: { minHeight: 36, justifyContent: 'center', paddingHorizontal: SP.sm },
  resetText: { color: C.muted, fontSize: 14, textDecorationLine: 'underline' },
});
