import { Text, type ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { useAuth } from '../../lib/auth';
import { useT } from '../../i18n';
import { C } from '../../lib/theme';

const icon = (glyph: string) => ({ color }: { color: ColorValue }) => <Text style={{ color, fontSize: 20 }}>{glyph}</Text>;

export default function TabsLayout() {
  const { me } = useAuth();
  const guru = me?.role === 'GURUSWAMI';
  const { t } = useT();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: C.bg },
        tabBarStyle: { backgroundColor: C.bg, borderTopColor: C.line },
        tabBarActiveTintColor: C.saffron,
        tabBarInactiveTintColor: C.muted,
      }}
    >
      <Tabs.Screen name="index" options={{ title: t.tabHome, tabBarIcon: icon('◉') }} />
      <Tabs.Screen name="pooja" options={{ title: t.tabPooja, tabBarIcon: icon('✦') }} />
      <Tabs.Screen name="community" options={{ title: me?.role === 'ADMIN' ? t.tabAdmin : t.tabCommunity, href: guru ? null : undefined, tabBarIcon: icon('❖') }} />
      <Tabs.Screen name="toolkit" options={{ title: t.tabToolkit, href: guru ? undefined : null, tabBarIcon: icon('❖') }} />
      <Tabs.Screen name="profile" options={{ title: t.tabProfile, tabBarIcon: icon('●') }} />
    </Tabs>
  );
}
