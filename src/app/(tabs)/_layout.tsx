import React from 'react';
import { Text, type ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { useAuth } from '../../lib/auth';
import { C } from '../../lib/theme';

const icon = (glyph: string) => ({ color }: { color: ColorValue }) => <Text style={{ color, fontSize: 20 }}>{glyph}</Text>;

export default function TabsLayout() {
  const { me } = useAuth();
  const guru = me?.role === 'GURUSWAMI';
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
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('◉') }} />
      <Tabs.Screen name="pooja" options={{ title: 'Pooja', tabBarIcon: icon('✦') }} />
      <Tabs.Screen name="deeksha" options={{ title: 'Deeksha', tabBarIcon: icon('◈') }} />
      <Tabs.Screen name="community" options={{ title: me?.role === 'ADMIN' ? 'Admin' : 'Community', href: guru ? null : undefined, tabBarIcon: icon('❖') }} />
      <Tabs.Screen name="toolkit" options={{ title: 'Toolkit', href: guru ? undefined : null, tabBarIcon: icon('❖') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon('●') }} />
    </Tabs>
  );
}
