import { useCallback, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../lib/api';
import { useT } from '../i18n';
import { C, SP } from '../lib/theme';
import { SideMenu } from './SideMenu';

export const APP_BAR_H = 48;
export const APP_NAME = 'Swamy Connect';

/**
 * The app name, centred and fixed at the top of the screen. It sits on the picture with no background
 * while the page is at the top; once the page scrolls, a frosted ribbon fades in behind it and stays.
 * The button on the left opens the side menu; the bell on the right opens the notifications, with a badge for
 * how many are unread. The count is fetched each time the page comes back into view.
 */
export function AppBar({ scrollY }: { scrollY: Animated.Value }) {
  const insets = useSafeAreaInsets();
  const { t } = useT();
  const [menu, setMenu] = useState(false);
  const [unread, setUnread] = useState(0);
  useFocusEffect(
    useCallback(() => {
      api<{ count: number }>('GET', '/me/notifications/unread')
        .then((r) => setUnread(r.count))
        .catch(() => {}); // no badge rather than an error
    }, []),
  );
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={unread ? `${t.notifications}, ${t.unreadN(unread)}` : t.notifications}
        onPress={() => router.push('/notifications')}
        hitSlop={8}
        style={({ pressed }) => [styles.btn, styles.right, { top: btnTop }, pressed && { opacity: 0.6 }]}
      >
        <Ionicons name={unread ? 'notifications' : 'notifications-outline'} size={25} color={C.gold} style={styles.shadow} />
        {unread > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{unread > 9 ? '9+' : unread}</Text>
          </View>
        )}
      </Pressable>
      <SideMenu open={menu} onClose={() => setMenu(false)} appName={APP_NAME} />
    </View>
  );
}

const styles = StyleSheet.create({
  right: { left: undefined, right: SP.sm },
  badge: { position: 'absolute', top: 4, right: 3, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: C.saffron, borderWidth: 1.5, borderColor: '#000', alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#000', fontSize: 11, fontWeight: '800' },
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
