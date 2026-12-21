import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { ApiError, api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useT } from '../i18n';
import { BackBtn, Btn, Card, ErrorText, Field, H1, Screen, Sub } from '../components/ui';
import { C } from '../lib/theme';

type Mine = {
  minPilgrimages: number;
  application: null | { status: string; fullName: string; location: string; deekshaCount: number; pilgrimageCount: number; firstPilgrimYear: number | null; experience: string; referees?: string };
};

/** Apply to become a Guruswami. An administrator checks every application. */
export default function ApplyGuru() {
  const { reload } = useAuth();
  const { t } = useT();
  const [min, setMin] = useState(18);
  const [resubmit, setResubmit] = useState(false);
  const [f, setF] = useState({ name: '', loc: '', dk: '', pil: '', first: '', exp: '', refs: '' });
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    api<Mine>('GET', '/guru/applications/mine')
      .then((m) => {
        setMin(m.minPilgrimages);
        const a = m.application;
        if (a && a.status !== 'APPROVED') {
          setResubmit(a.status !== 'REJECTED');
          setF({ name: a.fullName, loc: a.location, dk: String(a.deekshaCount), pil: String(a.pilgrimageCount), first: a.firstPilgrimYear ? String(a.firstPilgrimYear) : '', exp: a.experience, refs: a.referees ?? '' });
        }
      })
      .catch(() => {});
  }, []);

  const num = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);
  const submit = async () => {
    const pil = num(f.pil);
    const ok = f.name.trim().length >= 2 && f.loc.trim().length >= 2 && f.exp.trim().length >= 10 && pil >= min;
    setMissing(!ok);
    if (!ok) return;
    setBusy(true);
    setErr('');
    try {
      const first = num(f.first);
      await api('POST', '/guru/applications', {
        fullName: f.name.trim(),
        location: f.loc.trim(),
        deekshaCount: Number.isNaN(num(f.dk)) ? 0 : num(f.dk),
        pilgrimageCount: pil,
        firstPilgrimYear: Number.isNaN(first) ? undefined : first,
        experience: f.exp.trim(),
        referees: f.refs.trim() || undefined,
      });
      await reload().catch(() => {});
      router.back();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
      setBusy(false);
    }
  };

  return (
    <Screen>
      <BackBtn label={t.back} />
      <H1>{t.becomeGuru}</H1>
      <Sub>{t.applySub}</Sub>
      <Card>
        <Text style={{ color: C.ink, fontSize: 17, fontWeight: '700' }}>{t.requirement}</Text>
        <Sub style={{ fontSize: 14 }}>{t.minPilgrimages(min)}</Sub>
      </Card>
      <Card>
        <Field label={t.fullName} value={f.name} onChangeText={set('name')} maxLength={80} />
        <Field label={t.location} value={f.loc} onChangeText={set('loc')} maxLength={120} placeholder={t.townState} />
        <Field label={t.deekshasUndertaken} value={f.dk} onChangeText={set('dk')} keyboardType="number-pad" maxLength={3} />
        <Field label={t.pilgrimagesDone} value={f.pil} onChangeText={set('pil')} keyboardType="number-pad" maxLength={3} />
        <Field label={t.firstYear} value={f.first} onChangeText={set('first')} keyboardType="number-pad" maxLength={4} placeholder="1998" />
        <Field label={t.experience} value={f.exp} onChangeText={set('exp')} maxLength={1000} multiline placeholder={t.experienceHelp} style={{ minHeight: 96, textAlignVertical: 'top', paddingTop: 12 }} />
        <Field label={t.referees} value={f.refs} onChangeText={set('refs')} maxLength={1000} multiline placeholder={t.refereesHelp} style={{ minHeight: 80, textAlignVertical: 'top', paddingTop: 12 }} />
      </Card>
      {missing && <Text style={{ color: C.warn, fontSize: 15, fontWeight: '600' }}>{t.applyMissing(min)}</Text>}
      <ErrorText>{err}</ErrorText>
      <Btn title={resubmit ? t.resubmitApp : t.submitApp} onPress={submit} loading={busy} />
    </Screen>
  );
}
