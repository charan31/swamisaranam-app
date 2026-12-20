import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useT } from '../i18n';
import { C, SP } from '../lib/theme';
import { APP_NAME } from './AppBar';

/** The closing lines at the end of every page: the app's name, the chant and the tagline. */
export function Footer() {
  const { t, lang } = useT();
  const chantFont = lang === 'te' ? 'Ramaraja_400Regular' : lang === 'en' ? 'Cinzel_600SemiBold' : undefined;
  return (
    <View style={s.footer}>
      <Text style={s.name}>{APP_NAME}</Text>
      <View style={s.chantRow} accessible accessibilityLabel={t.footer}>
        {/* An icon, not the 🙏 emoji: the app's fonts have no emoji, so it would show as a blank gap. */}
        <MaterialCommunityIcons name="hands-pray" size={18} color={C.gold} />
        <Text style={[s.chant, { fontFamily: chantFont }]}>{t.footer}</Text>
      </View>
      <Text style={s.tagline}>{t.tagline}</Text>
      <View style={s.rule} />
    </View>
  );
}

const s = StyleSheet.create({
  footer: { alignItems: 'center', gap: SP.xs, paddingTop: SP.xl, paddingBottom: SP.lg },
  name: { color: C.gold, fontFamily: 'Cinzel_600SemiBold', fontSize: 22, letterSpacing: 1.5, textAlign: 'center' },
  chantRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 6 },
  chant: { color: C.gold, fontSize: 16, lineHeight: 28, textAlign: 'center', letterSpacing: 0.8, opacity: 0.9 },
  tagline: { color: C.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  rule: { width: 64, height: 2, borderRadius: 1, backgroundColor: C.gold, opacity: 0.6, marginTop: SP.sm },
});
