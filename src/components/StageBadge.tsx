import { StageIcon } from './StageIcon';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useT } from '../i18n';
import { swamyStage } from '../lib/swamy-stage';
import { C, SP } from '../lib/theme';

/**
 * A Swami's title for a Deeksha number, with its symbol: a gold medallion holding the symbol's icon, the title,
 * and "Deeksha 3 · Bell". `label` adds a small line above the title, such as "Your next Deeksha". `titleOnly` drops the
 * "Deeksha 3 · Bell" line, where the Deeksha number is already shown (the active Deeksha card); the medallion keeps the number.
 */
export function StageBadge({ n, label, titleOnly }: { n: number; label?: string; titleOnly?: boolean }) {
  const { t } = useT();
  const s = swamyStage(n, t);
  return (
    <View style={styles.band} accessible accessibilityLabel={[label, s.title, t.deekshaN(n, ''), s.symbol].filter(Boolean).join(', ')}>
      <LinearGradient colors={['rgba(212,173,85,0.16)', 'rgba(212,173,85,0.04)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={styles.medal}>
        <StageIcon name={s.icon} size={28} color={C.gold} />
        <View style={styles.year}>
          <Text style={styles.yearText}>{s.year}</Text>
        </View>
      </View>
      <View style={styles.text}>
        {!!label && <Text style={styles.label}>{label}</Text>}
        <Text style={styles.title}>{s.title}</Text>
        {!titleOnly && (
          <Text style={styles.sub}>
            {s.symbol ? `${t.deekshaN(n, '')} · ${s.symbol}` : t.deekshaN(n, '')}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  band: { flexDirection: 'row', alignItems: 'center', gap: SP.md, padding: SP.md, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(212,173,85,0.35)', overflow: 'hidden' },
  medal: { width: 56, height: 56, borderRadius: 28, borderWidth: 1.5, borderColor: C.gold, backgroundColor: '#1a140b', alignItems: 'center', justifyContent: 'center' },
  // The year of the 18 in a small gold disc on the medallion's edge.
  year: { position: 'absolute', right: -4, bottom: -4, minWidth: 22, height: 22, paddingHorizontal: 4, borderRadius: 11, backgroundColor: C.gold, borderWidth: 2, borderColor: C.card, alignItems: 'center', justifyContent: 'center' },
  yearText: { color: '#000', fontSize: 11, fontWeight: '800' },
  text: { flex: 1, gap: 2 },
  label: { color: C.saffron, fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  title: { color: C.gold, fontSize: 20, fontWeight: '700', lineHeight: 26 },
  sub: { color: C.muted, fontSize: 14, lineHeight: 19 },
});
