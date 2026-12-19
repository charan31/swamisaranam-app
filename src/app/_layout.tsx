import React from 'react';
import { ActivityIndicator } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../lib/auth';
import { API_URL } from '../lib/config';
import { Btn, Centered, H1, Sub } from '../components/ui';
import { C } from '../lib/theme';

function Gate() {
  const { status, me, offline, needsName, reload } = useAuth();

  if (!API_URL) {
    return (
      <Centered>
        <H1>Server not set</H1>
        <Sub>This build has no server address. Set EXPO_PUBLIC_API_URL and start the app again.</Sub>
      </Centered>
    );
  }
  if (status === 'loading') {
    return (
      <Centered>
        <ActivityIndicator color={C.saffron} />
      </Centered>
    );
  }
  if (status === 'in' && !me && offline) {
    return (
      <Centered>
        <H1>No connection</H1>
        <Sub>We could not reach the server. Your sign-in is saved on this phone.</Sub>
        <Btn title="Try again" onPress={() => reload().catch(() => {})} />
      </Centered>
    );
  }

  const signedIn = status === 'in' && !needsName;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="pooja-steps" options={{ headerShown: true, title: 'Daily pooja', headerStyle: { backgroundColor: C.bg }, headerTintColor: C.saffron, headerTitleStyle: { color: C.ink } }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function Root() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="light" />
        <Gate />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
