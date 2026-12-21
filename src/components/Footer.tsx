import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useT } from '../i18n';
import { C, SP } from '../lib/theme';
import { APP_NAME } from './AppBar';

/**
 * The closing lines at the end of every page: the chant between two gold praying-hands icons, the app's name with ©,
 * and the tagline in a light italic. Cormorant Garamond is a Latin font, so other scripts use their own fonts.
 */
export function Footer() {
  const { t, lang } = useT();
  const en = lang === 'en';
  const chantFont = en ? 'CormorantGaramond_600SemiBold' : lang === 'te' ? 'Ramaraja_400Regular' : undefined;
  return (
    <View style={s.footer}>
      <View style={s.ornament}>
        <View style={s.line} />
        <View style={s.diamond} />
        <View style={s.line} />
      </View>

      <View style={s.chantRow} accessible accessibilityLabel={t.footer}>
        {/* An icon, not the 🙏 emoji: the app's fonts have no emoji, so it would show as a blank gap. */}
        <MaterialCommunityIcons name="hands-pray" size={20} color={C.gold} />
        <Text style={[s.chant, en ? s.chantEn : { fontFamily: chantFont }]}>{t.footer}</Text>
        {/* Mirrored, so the two hands face the chant from either side. */}
        <MaterialCommunityIcons name="hands-pray" size={20} color={C.gold} style={s.mirror} />
      </View>

      <Text style={s.name} accessibilityLabel={`Copyright ${APP_NAME}`}>
        © {APP_NAME}
      </Text>

      <Text style={[s.tagline, en ? s.taglineEn : s.taglineOther]}>{t.tagline}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  // A clear gap above, so the footer stands apart from the page.
  footer: { alignItems: 'center', gap: SP.sm, marginTop: SP.xl * 2, paddingTop: SP.xl, paddingBottom: SP.lg },
  ornament: { flexDirection: 'row', alignItems: 'center', gap: SP.sm, marginBottom: SP.sm },
  line: { width: 48, height: StyleSheet.hairlineWidth, backgroundColor: C.gold, opacity: 0.55 },
  diamond: { width: 6, height: 6, backgroundColor: C.gold, opacity: 0.8, transform: [{ rotate: '45deg' }] },

  chantRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: SP.sm },
  mirror: { transform: [{ scaleX: -1 }] },
  chant: { flexShrink: 1, color: C.gold, fontSize: 17, lineHeight: 28, textAlign: 'center', letterSpacing: 0.6 },
  chantEn: { fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 22, lineHeight: 30, letterSpacing: 0.4 },

  name: { color: C.gold, opacity: 0.75, fontFamily: 'Cinzel_600SemiBold', fontSize: 13, letterSpacing: 2.2, textAlign: 'center' },

  tagline: { color: C.muted, textAlign: 'center' },
  taglineEn: { fontFamily: 'CormorantGaramond_300Light_Italic', fontSize: 18, lineHeight: 24, letterSpacing: 0.5 },
  taglineOther: { fontSize: 14, lineHeight: 20, fontWeight: '300' },
});
