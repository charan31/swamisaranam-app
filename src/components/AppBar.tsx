import { useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../i18n';
import { C, SP } from '../lib/theme';
import { SideMenu } from './SideMenu';

export const APP_BAR_H = 48;
export const APP_NAME = 'Swamy Connect';

/**
 * The app name, centred and fixed at the top of the screen. It sits on the picture with no background
 * while the page is at the top; once the page scrolls, a frosted ribbon fades in behind it and stays.
 * The button on the left opens the side menu.
 */
export function AppBar({ scrollY }: { scrollY: Animated.Value }) {
  const insets = useSafeAreaInsets();
  const { t } = useT();
  const [menu, setMenu] = useState(false);
  const btnTop = insets.top + (APP_BAR_H - 44) / 2;
  const ribbon = scrollY.interpolate({ inputRange: [0, 40], outputRange: [0, 1], extrapolate: 'clamp' });
  return (
    <View pointerEvents="box-none" style={[styles.bar, { paddingTop: insets.top, height: insets.top + APP_BAR_H }]}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: ribbon }]}>
        <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, styles.tint]} />
      </Animated.View>
      <Animated.Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
        {APP_NAME}
      </Animated.Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.menu}
        onPress={() => setMenu(true)}
        hitSlop={8}
        style={({ pressed }) => [styles.btn, { top: btnTop }, pressed && { opacity: 0.6 }]}
      >
        <Ionicons name="menu" size={28} color={C.gold} style={styles.shadow} />
      </Pressable>
      <SideMenu open={menu} onClose={() => setMenu(false)} appName={APP_NAME} />
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { position: 'absolute', left: SP.sm, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  shadow: { textShadowColor: 'rgba(0,0,0,0.7)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, alignItems: 'center', justifyContent: 'center' },
  tint: { backgroundColor: 'rgba(0,0,0,0.45)', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.gold },
  title: {
    color: C.gold,
    fontFamily: 'Cinzel_600SemiBold',
    fontSize: 22,
    letterSpacing: 1,
    textShadowColor: 'rgba(0,0,0,0.7)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
});
