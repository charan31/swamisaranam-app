import { useState } from 'react';
import { ImageBackground, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { APP_NAME } from '../components/AppBar';
import { CityField } from '../components/CityField';
import { LangSheet } from '../components/LangSheet';
import { Btn, Card, ErrorText, Field, Label, Sub } from '../components/ui';
import { POOJA_LANGS, langLabel, type PoojaLang } from '../lib/pooja-lang';
import { C, SP } from '../lib/theme';

const langName = (id: PoojaLang) => POOJA_LANGS.find((l) => l.id === id)!.name;

export default function SignIn() {
  const { needsName, requestOtp, verifyOtp, saveProfile, status } = useAuth();
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [lang, setLang] = useState<PoojaLang>('en'); // English unless the person picks another
  const [langOpen, setLangOpen] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const insets = useSafeAreaInsets();

  const run = async (fn: () => Promise<void>) => {
    setErr('');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const showName = status === 'in' && needsName;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ImageBackground source={require('../../assets/images/padinettampadi.jpg')} resizeMode="cover" style={StyleSheet.absoluteFill}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.72)' }]} />
      </ImageBackground>
      {/* Centred on the screen; scrolls only when the keyboard or a large text size needs the room. */}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.page, { paddingTop: insets.top + SP.xl, paddingBottom: insets.bottom + SP.xl }]}
      >
        <View style={styles.brand}>
          <Text style={styles.om} accessibilityElementsHidden importantForAccessibility="no">ॐ</Text>
          <Text accessibilityRole="header" style={styles.appName}>{APP_NAME}</Text>
          <Text style={styles.chant}>Swamiye Saranam Ayyappa</Text>
          <Text style={styles.tagline}>Connect. Devote. Journey Together.</Text>
        </View>
        <View style={styles.body}>
        {showName ? (
          <>
            <Card>
              <Field label="Name" value={name} onChangeText={setName} maxLength={80} autoComplete="name" textContentType="name" />
              <CityField label="City or town (optional)" value={city} placeId={placeId} placeholder="Start typing your city" onChange={(c, id) => { setCity(c); setPlaceId(id); }} />
              <Label>App language (optional)</Label>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`App language: ${langName(lang)}`}
                onPress={() => setLangOpen(true)}
                style={({ pressed }) => [styles.langRow, pressed && { opacity: 0.7 }]}
              >
                <Ionicons name="language" size={20} color={C.gold} />
                <Text style={styles.langValue}>{langLabel(lang)}</Text>
                <Ionicons name="chevron-down" size={18} color={C.muted} />
              </Pressable>
              <Sub>You can change this any time in Profile.</Sub>
            </Card>
            <ErrorText>{err}</ErrorText>
            <Btn title="Continue" loading={busy} disabled={!name.trim()} onPress={() => run(() => saveProfile(name, city, lang, placeId))} />
            <LangSheet visible={langOpen} value={lang} title="App language" onPick={(l) => { setLang(l); setLangOpen(false); }} onClose={() => setLangOpen(false)} />
          </>
        ) : step === 'phone' ? (
          <>
            <Text style={styles.lead}>Sign in with your mobile number</Text>
            <View style={styles.phoneRow}>
              <Text style={styles.cc}>+91</Text>
              <TextInput
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                autoComplete="tel"
                textContentType="telephoneNumber"
                placeholder="98480 00000"
                placeholderTextColor={C.muted}
                accessibilityLabel="Mobile number"
                maxLength={16}
                style={styles.phoneInput}
              />
            </View>
            <ErrorText>{err}</ErrorText>
            <Btn
              title="Continue"
              loading={busy}
              disabled={phone.replace(/\D/g, '').length < 10}
              onPress={() =>
                run(async () => {
                  const r = await requestOtp(phone);
                  // Development: the server hands back the code (no SMS is sent), so sign in with it straight away
                  // and skip the code screen. A real server never returns the code, so the code screen shows there.
                  if (r.devCode) return verifyOtp(phone, r.devCode);
                  setCode('');
                  setStep('code');
                })
              }
            />
          </>
        ) : (
          <>
            <Text style={styles.lead}>Enter the code</Text>
            <Sub style={{ textAlign: 'center' }}>We sent a 6 digit code to {phone}.</Sub>
            <Card>
              <Field label="Code" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} />
            </Card>
            <ErrorText>{err}</ErrorText>
            <Btn title="Verify" loading={busy} disabled={code.length !== 6} onPress={() => run(() => verifyOtp(phone, code))} />
            <Btn title="Use a different number" kind="ghost" onPress={() => { setErr(''); setStep('phone'); }} />
          </>
        )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: SP.xl, gap: SP.xl },
  brand: { alignItems: 'center', gap: SP.xs },
  om: { color: C.saffron, fontSize: 56, lineHeight: 72 },
  appName: { color: C.gold, fontFamily: 'Cinzel_600SemiBold', fontSize: 34, letterSpacing: 1.5, textAlign: 'center' },
  chant: { color: C.muted, fontFamily: 'Cinzel_600SemiBold', fontSize: 14, letterSpacing: 1, textAlign: 'center' },
  tagline: { color: C.ink, fontSize: 15, fontWeight: '500', letterSpacing: 0.4, textAlign: 'center', marginTop: SP.sm, opacity: 0.85 },
  body: { width: '100%', maxWidth: 440, alignSelf: 'center', gap: SP.md },
  lead: { color: C.ink, fontSize: 20, fontWeight: '700', textAlign: 'center' },
  phoneRow: { flexDirection: 'row', alignItems: 'center', minHeight: 56, borderRadius: 14, borderWidth: 1, borderColor: C.gold, backgroundColor: 'rgba(18,18,18,0.92)', paddingHorizontal: SP.md },
  cc: { color: C.ink, fontSize: 18, fontWeight: '600', paddingRight: SP.md, marginRight: SP.md, borderRightWidth: 1, borderRightColor: C.line },
  langRow: { flexDirection: 'row', alignItems: 'center', gap: SP.sm, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.bg, paddingHorizontal: 12 },
  langValue: { flex: 1, color: C.ink, fontSize: 16, fontWeight: '600' },
  phoneInput: { flex: 1, color: C.ink, fontSize: 18, minHeight: 56, letterSpacing: 0.5 },
});
