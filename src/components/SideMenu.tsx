import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { useAuth } from '../lib/auth';
import { useChangeLanguage } from '../lib/language';
import { langLabel, type PoojaLang } from '../lib/pooja-lang';
import { LangSheet } from './LangSheet';
import { useT } from '../i18n';
import { C, SP } from '../lib/theme';

type Icon = React.ComponentProps<typeof Ionicons>['name'];

/**
 * A panel that slides in from the left: Profile and the app language first, then links to the main pages, and
 * Sign out at the bottom.
 */
export function SideMenu({ open, onClose, appName }: { open: boolean; onClose: () => void; appName: string }) {
  const { t, lang } = useT();
  const { me, signOut } = useAuth();
  const changeLanguage = useChangeLanguage();
  const [langOpen, setLangOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const w = Math.min(320, Math.round(winW * 0.82));
  const x = useRef(new Animated.Value(0)).current; // 0 = hidden, 1 = shown
  // Stays mounted while the panel slides out, then unmounts.
  const [shown, setShown] = useState(open);

  useEffect(() => {
    if (open) setShown(true);
    Animated.timing(x, { toValue: open ? 1 : 0, duration: 220, useNativeDriver: true }).start(({ finished }) => {
      if (finished && !open) setShown(false);
    });
  }, [open, x]);

  const go = (href: Href) => {
    onClose();
    router.navigate(href);
  };
  // The Deeksha pages, then (after a divider) help about the app.
  const items: { key: string; icon: Icon; label: string; href: Href; divider?: boolean }[] = [
    { key: 'pooja', icon: 'flame-outline', label: t.dailyPooja, href: '/pooja' },
    { key: 'guide', icon: 'book-outline', label: t.deekshaRules, href: '/deeksha' },
    { key: 'cal', icon: 'calendar-outline', label: t.sabarimalaCal, href: '/sabarimala-calendar' },
    { key: 'journey', icon: 'trail-sign-outline', label: t.myJourney, href: '/journey' },
    { key: 'history', icon: 'time-outline', label: t.historyTitle, href: '/deeksha-history' },
    { key: 'how', icon: 'help-circle-outline', label: t.howTo, href: '/how-to-use', divider: true },
    { key: 'about', icon: 'information-circle-outline', label: t.aboutUs, href: '/about' },
  ];
  const pickLang = async (l: PoojaLang) => {
    setLangOpen(false);
    try {
      await changeLanguage(l);
    } catch {
      Alert.alert(t.couldNotSave);
    }
  };
  const askSignOut = () =>
    Alert.alert(t.signOutTitle, t.signOutBody, [
      { text: t.cancel, style: 'cancel' },
      { text: t.signOut, style: 'destructive', onPress: () => { onClose(); signOut(); } },
    ]);

  return (
    <Modal visible={shown} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: x }]}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={t.close} onPress={onClose} />
      </Animated.View>
      <Animated.View
        accessibilityViewIsModal
        style={[
          styles.panel,
          { width: w, paddingTop: insets.top + SP.md, paddingBottom: insets.bottom + SP.md },
          { transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-w, 0] }) }] },
        ]}
      >
        <View style={styles.head}>
          <Text style={styles.brand}>{appName}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t.close} onPress={onClose} hitSlop={8} style={styles.iconBtn}>
            <Ionicons name="close" size={24} color={C.muted} />
          </Pressable>
        </View>
        {!!me?.displayName && <Text style={styles.who}>{me.displayName}</Text>}
        <View style={styles.top}>
          <Pressable accessibilityRole="link" onPress={() => go('/profile')} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <Ionicons name="person-circle-outline" size={22} color={C.gold} />
            <Text style={styles.label}>{t.profile}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t.language}: ${langLabel(lang)}`}
            onPress={() => setLangOpen(true)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <Ionicons name="language" size={22} color={C.gold} />
            <Text style={[styles.label, { flex: 1 }]}>{t.language}</Text>
            <Text style={styles.value}>{langLabel(lang)}</Text>
            <Ionicons name="chevron-forward" size={18} color={C.muted} />
          </Pressable>
        </View>
        <View style={styles.list}>
          {items.map((it) => (
            <View key={it.key}>
              {it.divider && <View style={styles.divider} accessibilityElementsHidden importantForAccessibility="no" />}
              <Pressable accessibilityRole="link" onPress={() => go(it.href)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <Ionicons name={it.icon} size={22} color={C.gold} />
                <Text style={styles.label}>{it.label}</Text>
              </Pressable>
            </View>
          ))}
        </View>
        <Pressable accessibilityRole="button" onPress={askSignOut} style={({ pressed }) => [styles.row, styles.signOut, pressed && styles.pressed]}>
          <Ionicons name="log-out-outline" size={22} color={C.err} />
          <Text style={[styles.label, { color: C.err }]}>{t.signOut}</Text>
        </Pressable>
      </Animated.View>
      {/* Inside the menu's modal so it can show on top of it. */}
      <LangSheet visible={langOpen} value={lang} title={t.language} onPick={pickLang} onClose={() => setLangOpen(false)} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(0,0,0,0.6)' },
  panel: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: C.card, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: C.gold, paddingHorizontal: SP.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  brand: { color: C.gold, fontFamily: 'Cinzel_600SemiBold', fontSize: 20, letterSpacing: 1, flexShrink: 1 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  who: { color: C.muted, fontSize: 15, marginBottom: SP.md },
  top: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, paddingVertical: SP.sm },
  value: { color: C.muted, fontSize: 15 },
  list: { flex: 1, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, paddingTop: SP.sm },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginVertical: SP.sm, marginHorizontal: SP.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: SP.md, minHeight: 52, paddingHorizontal: SP.sm, borderRadius: 12 },
  pressed: { backgroundColor: C.soft },
  label: { color: C.ink, fontSize: 17, fontWeight: '600', flexShrink: 1 },
  signOut: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, borderRadius: 0 },
});
