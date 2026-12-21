import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useT } from '../i18n';
import { BackBtn, Screen } from '../components/ui';
import { C, SP } from '../lib/theme';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
type Step = { title: string; body: string; icon: Icon; href: Href };

/**
 * How to use the app, from the side menu: the everyday steps of a Deeksha for every Swami, and for a Guru Swamy the
 * steps of looking after their Swamis. Each step has a shortcut to the screen it talks about. The text is in the
 * language files (t.howSteps, t.howGuruSteps); the icons and shortcuts are here, in the same order.
 */
export default function HowToUse() {
  const { t } = useT();
  const { me } = useAuth();
  const swami = me?.role === 'SWAMI';
  const guru = me?.role === 'GURUSWAMI';
  const admin = me?.role === 'ADMIN';

  // Start your Deeksha opens the running Deeksha when there is one.
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (admin) return;
    api<{ active: unknown }>('GET', '/deeksha').then((v) => setActive(!!v.active), () => {});
  }, [admin]);

  const every: [Icon, Href][] = [
    ['person-circle-outline', '/profile'],
    ['flag-outline', active ? '/active-deeksha' : '/start-deeksha'],
    ['checkbox-outline', '/'],
    ['musical-notes-outline', '/'],
    ['flame-outline', '/pooja'],
    ['people-outline', '/profile'],
    ['notifications-outline', '/notifications'],
    ['trophy-outline', '/deeksha-history'],
  ];
  const forGuru: [Icon, Href][] = [
    ['qr-code-outline', '/profile'],
    ['person-add-outline', '/guru-members'],
    ['ribbon-outline', '/guru-niyamalu'],
    ['calendar-outline', '/manage-events'],
  ];
  const steps = (texts: string[][], meta: [Icon, Href][]): Step[] => texts.map(([title, body], i) => ({ title, body, icon: meta[i][0], href: meta[i][1] }));
  // Linking a Guru Swamy is for Swamis only.
  const mine = steps(t.howSteps, every).filter((_, i) => i !== 5 || swami);
  const guruSteps = guru ? steps(t.howGuruSteps, forGuru) : [];

  return (
    <Screen>
      <BackBtn label={t.back} />

      <View style={styles.hero}>
        <LinearGradient colors={['rgba(212,173,85,0.22)', 'rgba(240,144,58,0.06)', 'rgba(0,0,0,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={styles.heroIcon} accessibilityElementsHidden importantForAccessibility="no">
          <MaterialCommunityIcons name="hands-pray" size={30} color={C.gold} />
        </View>
        <Text accessibilityRole="header" style={styles.h1}>
          {t.howTo}
        </Text>
        <Text style={styles.sub}>{t.howToSub}</Text>
      </View>

      <Section title={t.howForAll} steps={mine} open={t.howOpen} />
      {guruSteps.length > 0 && <Section title={t.howForGuru} steps={guruSteps} open={t.howOpen} start={mine.length} />}

      <View style={styles.tip}>
        <MaterialCommunityIcons name="om" size={20} color={C.gold} accessibilityElementsHidden importantForAccessibility="no" />
        <Text style={styles.tipText}>{t.howTip}</Text>
      </View>
    </Screen>
  );
}

/** A titled list of steps as a numbered timeline. `start` continues the numbering from an earlier section. */
function Section({ title, steps, open, start = 0 }: { title: string; steps: Step[]; open: string; start?: number }) {
  return (
    <View style={{ gap: SP.sm }}>
      <Text accessibilityRole="header" style={styles.section}>
        {title}
      </Text>
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        return (
          <View key={s.title} style={styles.stepRow}>
            <View style={styles.rail} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={styles.num}>
                <Text style={styles.numText}>{start + i + 1}</Text>
              </View>
              {!last && <View style={styles.line} />}
            </View>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${start + i + 1}. ${s.title}. ${s.body}`}
              accessibilityHint={open}
              onPress={() => router.navigate(s.href)}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}
            >
              <View style={styles.cardHead}>
                <View style={styles.icon}>
                  <Ionicons name={s.icon} size={20} color={C.gold} />
                </View>
                <Text style={styles.title}>{s.title}</Text>
              </View>
              <Text style={styles.body}>{s.body}</Text>
              <View style={styles.open}>
                <Text style={styles.openText}>{open}</Text>
                <Ionicons name="arrow-forward" size={15} color={C.saffron} />
              </View>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 20, borderWidth: 1, borderColor: C.gold, backgroundColor: C.card, padding: SP.lg, gap: SP.sm, overflow: 'hidden' },
  heroIcon: { width: 56, height: 56, borderRadius: 28, borderWidth: 1.5, borderColor: C.gold, backgroundColor: '#1a140b', alignItems: 'center', justifyContent: 'center' },
  h1: { color: C.ink, fontSize: 26, fontWeight: '800', lineHeight: 32 },
  sub: { color: C.muted, fontSize: 16, lineHeight: 23 },

  section: { color: C.saffron, fontSize: 13, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginTop: SP.md },
  stepRow: { flexDirection: 'row', gap: SP.md },
  rail: { width: 32, alignItems: 'center' },
  num: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  numText: { color: '#000', fontSize: 15, fontWeight: '800' },
  line: { flex: 1, width: 2, backgroundColor: 'rgba(212,173,85,0.35)', marginTop: 4, marginBottom: -SP.sm - 4 },

  card: { flex: 1, backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 16, padding: SP.md, gap: 6 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: SP.sm },
  icon: { width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(212,173,85,0.12)', alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, color: C.ink, fontSize: 17, fontWeight: '700', lineHeight: 22 },
  body: { color: C.muted, fontSize: 15, lineHeight: 22 },
  open: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 2 },
  openText: { color: C.saffron, fontSize: 14, fontWeight: '700' },

  tip: { flexDirection: 'row', alignItems: 'center', gap: SP.sm, padding: SP.md, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(212,173,85,0.35)', marginTop: SP.md },
  tipText: { flex: 1, color: C.ink, fontSize: 15, lineHeight: 22, fontStyle: 'italic' },
});
