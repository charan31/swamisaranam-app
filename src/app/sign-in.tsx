import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Btn, Card, ErrorText, Field, H1, Screen, Sub } from '../components/ui';
import { C } from '../lib/theme';

export default function SignIn() {
  const { needsName, requestOtp, verifyOtp, saveProfile, status } = useAuth();
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [dev, setDev] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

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
      <Screen>
        {showName ? (
          <>
            <H1>Your details</H1>
            <Sub>Your Guruswami sees only your name and city until you accept sharing.</Sub>
            <Card>
              <Field label="Name" value={name} onChangeText={setName} maxLength={80} autoComplete="name" textContentType="name" />
              <Field label="City or town (optional)" value={city} onChangeText={setCity} maxLength={80} />
            </Card>
            <ErrorText>{err}</ErrorText>
            <Btn title="Continue" loading={busy} disabled={!name.trim()} onPress={() => run(() => saveProfile(name, city))} />
          </>
        ) : step === 'phone' ? (
          <>
            <H1>Swami Saranam</H1>
            <Sub>Sign in with your mobile number. We send a 6 digit code.</Sub>
            <Card>
              <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="98480 00000" />
            </Card>
            <ErrorText>{err}</ErrorText>
            <Btn
              title="Send code"
              loading={busy}
              disabled={phone.replace(/\D/g, '').length < 10}
              onPress={() =>
                run(async () => {
                  const r = await requestOtp(phone);
                  setDev(r.devCode ?? '');
                  setCode('');
                  setStep('code');
                })
              }
            />
          </>
        ) : (
          <>
            <H1>Enter the code</H1>
            <Sub>We sent a 6 digit code to {phone}.</Sub>
            {!!dev && (
              <Card>
                <Sub style={{ color: C.ink }}>Development only</Sub>
                <Sub>No SMS is sent in development. Your code is {dev}.</Sub>
              </Card>
            )}
            <Card>
              <Field label="Code" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} />
            </Card>
            <ErrorText>{err}</ErrorText>
            <Btn title="Verify" loading={busy} disabled={code.length !== 6} onPress={() => run(() => verifyOtp(phone, code))} />
            <Btn title="Use a different number" kind="ghost" onPress={() => { setErr(''); setStep('phone'); }} />
          </>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}
