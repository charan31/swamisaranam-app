import { StyleSheet, Text, View } from 'react-native';
import { useT } from '../i18n';
import type { GuruCard } from '../lib/profile';
import { Card, Chip, KV, Sub } from './ui';
import { C, SP } from '../lib/theme';

/** A Guruswami's public card: never a phone number or an exact address. */
export function GuruProfileCard({ g }: { g: GuruCard }) {
  const { t } = useT();
  const initials = g.name
    .split(' ')
    .filter((w) => w && w[0] !== '(')
    .map((w) => w[0])
    .slice(0, 2)
    .join('');
  return (
    <Card>
      <View style={styles.head}>
        <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no">
          <Text style={styles.avatarText}>{initials}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{g.name}</Text>
          {!!g.location && <Sub style={{ fontSize: 14 }}>{g.location}</Sub>}
        </View>
      </View>
      <Chip text={t.verifiedGuru} tone="gold" />
      <KV k={t.guruCode} v={g.code} />
      {g.sinceYear ? <KV k={t.guruSince} v={g.sinceYear} /> : null}
      {g.pilgrimages != null ? <KV k={t.pilgrimages} v={g.pilgrimages} /> : null}
      {g.members != null ? <KV k={t.swamisInGroup} v={g.members} /> : null}
      {!!g.intro && <Sub style={{ fontSize: 14 }}>{g.intro}</Sub>}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: SP.md },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: C.saffron, fontSize: 16, fontWeight: '700' },
  name: { color: C.ink, fontSize: 17, fontWeight: '700' },
});
