import { ActivityIndicator } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../lib/auth';
import { API_URL } from '../lib/config';
import { Btn, Centered, H1, Sub } from '../components/ui';
import { C } from '../lib/theme';
import { useT } from '../i18n';
import { useFonts } from 'expo-font';
import { Cinzel_600SemiBold } from '@expo-google-fonts/cinzel/600SemiBold';
import { Ramaraja_400Regular } from '@expo-google-fonts/ramaraja/400Regular';
import { CormorantGaramond_600SemiBold } from '@expo-google-fonts/cormorant-garamond/600SemiBold';
import { CormorantGaramond_300Light_Italic } from '@expo-google-fonts/cormorant-garamond/300Light_Italic';

function Gate() {
  const { status, me, offline, needsName, reload } = useAuth();
  const { t } = useT();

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
        <H1>{t.noConnection}</H1>
        <Sub>{t.noConnectionBody}</Sub>
        <Btn title={t.tryAgain} onPress={() => reload().catch(() => {})} />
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
        <Stack.Screen name="deeksha" />
        <Stack.Screen name="sabarimala-calendar" />
        <Stack.Screen name="manage-events" />
        <Stack.Screen name="journey" />
        <Stack.Screen name="deeksha-history" />
        <Stack.Screen name="start-deeksha" />
        <Stack.Screen name="active-deeksha" />
        <Stack.Screen name="join-guru" />
        <Stack.Screen name="my-guru" />
        <Stack.Screen name="apply-guru" />
        <Stack.Screen name="how-to-use" />
        <Stack.Screen name="about" />
        <Stack.Screen name="guru-members" />
        <Stack.Screen name="guru-member" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="guru-group" />
        <Stack.Screen name="guru-profile" />
        <Stack.Screen name="guru-irumudi" />
        <Stack.Screen name="guru-niyamalu" />
        <Stack.Screen name="admin-application" />
        <Stack.Screen name="admin-content" />
      </Stack.Protected>
    </Stack>
  );
}

export default function Root() {
  // Fonts for the Om Sri Swamiye Saranam Ayyappa line on Home. Text shows in the system font until they load.
  useFonts({ Cinzel_600SemiBold, Ramaraja_400Regular, CormorantGaramond_600SemiBold, CormorantGaramond_300Light_Italic });
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="light" />
        <Gate />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
