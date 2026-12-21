import { StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { useT } from '../i18n';
import { APP_NAME } from '../components/AppBar';
import { BackBtn, Screen } from '../components/ui';
import { C, SP } from '../lib/theme';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
const OFFER_ICONS: Icon[] = ['calendar-outline', 'book-outline', 'people-outline', 'trophy-outline'];
const PROMISE_ICONS: Icon[] = ['shield-checkmark-outline', 'location-outline', 'heart-outline'];

/** About us, from the side menu: what the app is for, what it offers, and its promises about privacy. */
export default function About() {
  const { t, lang } = useT();
  const version = Constants.expoConfig?.version;
  return (
    <Screen>
      <BackBtn label={t.back} />

      <View style={styles.hero}>
        <LinearGradient colors={['rgba(212,173,85,0.22)', 'rgba(240,144,58,0.06)', 'rgba(0,0,0,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={styles.medal} accessibilityElementsHidden importantForAccessibility="no">
          <MaterialCommunityIcons name="om" size={34} color={C.gold} />
        </View>
        <Text accessibilityRole="header" style={styles.brand}>
          {APP_NAME}
        </Text>
        <Text style={[styles.tagline, lang === 'en' && styles.taglineEn]}>{t.tagline}</Text>
        <Text style={styles.lead}>{t.aboutLead}</Text>
      </View>

      <Section title={t.aboutPurposeTitle}>
        <Text style={styles.body}>{t.aboutPurpose}</Text>
      </Section>

      <Section title={t.aboutOfferTitle}>
        {t.aboutOffer.map((x, i) => (
          <Row key={x} icon={OFFER_ICONS[i] ?? 'checkmark-outline'} text={x} />
        ))}
      </Section>

      <Section title={t.aboutPromiseTitle}>
        {t.aboutPromise.map((x, i) => (
          <Row key={x} icon={PROMISE_ICONS[i] ?? 'checkmark-outline'} text={x} />
        ))}
      </Section>

      <View style={styles.close}>
        <View style={styles.chant}>
          <MaterialCommunityIcons name="hands-pray" size={18} color={C.gold} accessibilityElementsHidden importantForAccessibility="no" />
          <Text style={styles.chantText}>Swamiye Saranam Ayyappa</Text>
          <MaterialCommunityIcons name="hands-pray" size={18} color={C.gold} style={{ transform: [{ scaleX: -1 }] }} accessibilityElementsHidden importantForAccessibility="no" />
        </View>
        {!!version && (
          <Text style={styles.version}>
            {APP_NAME} · {t.aboutVersion} {version}
          </Text>
        )}
      </View>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.section}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function Row({ icon, text }: { icon: Icon; text: string }) {
  return (
    <View style={styles.row}>
      <View style={styles.icon} accessibilityElementsHidden importantForAccessibility="no">
        <Ionicons name={icon} size={18} color={C.gold} />
      </View>
      <Text style={styles.rowText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 20, borderWidth: 1, borderColor: C.gold, backgroundColor: C.card, padding: SP.lg, gap: SP.sm, alignItems: 'center', overflow: 'hidden' },
  medal: { width: 68, height: 68, borderRadius: 34, borderWidth: 2, borderColor: C.gold, backgroundColor: '#1a140b', alignItems: 'center', justifyContent: 'center', marginBottom: SP.xs },
  brand: { color: C.gold, fontSize: 28, fontFamily: 'Cinzel_600SemiBold', letterSpacing: 1, textAlign: 'center' },
  tagline: { color: C.muted, fontSize: 16, textAlign: 'center' },
  taglineEn: { fontFamily: 'CormorantGaramond_300Light_Italic', fontSize: 19 },
  lead: { color: C.ink, fontSize: 16, lineHeight: 24, textAlign: 'center', marginTop: SP.xs },

  card: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 16, padding: SP.lg, gap: SP.md },
  section: { color: C.saffron, fontSize: 13, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  body: { color: C.ink, fontSize: 16, lineHeight: 25 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: SP.md },
  icon: { width: 32, height: 32, borderRadius: 10, backgroundColor: 'rgba(212,173,85,0.12)', alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, color: C.ink, fontSize: 15, lineHeight: 22, paddingTop: 5 },

  close: { alignItems: 'center', gap: SP.sm, marginTop: SP.md },
  chant: { flexDirection: 'row', alignItems: 'center', gap: SP.sm },
  chantText: { color: C.gold, fontSize: 20, fontFamily: 'CormorantGaramond_600SemiBold' },
  version: { color: C.muted, fontSize: 13 },
});
