import { useCallback, useState } from 'react';
import { Alert, Text } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ApiError, api } from '../lib/api';
import { useT } from '../i18n';
import { SHARE_KEYS, shareLabel, type Association, type GuruCard, type Share } from '../lib/profile';
import { GuruProfileCard } from '../components/GuruProfileCard';
import { BackBtn, Btn, Card, ErrorText, H1, Screen, Sub, SwitchRow } from '../components/ui';
import { C } from '../lib/theme';

/** Who can see the Swami's progress, and what. Changes apply at once. */
export default function MyGuru() {
  const { t } = useT();
  const [a, setA] = useState<Association | null>(null);
  const [card, setCard] = useState<GuruCard | null>(null);
  const [err, setErr] = useState('');

  useFocusEffect(
    useCallback(() => {
      api<Association[]>('GET', '/associations')
        .then((as) => {
          const cur = as.find((x) => x.status === 'ACTIVE') ?? null;
          if (!cur) return router.back();
          setA(cur);
          api<GuruCard>('GET', `/gurus/lookup?code=${encodeURIComponent(cur.guru.code)}`)
            .then(setCard)
            .catch(() => setCard({ code: cur.guru.code, name: cur.guru.name, location: cur.guru.location, intro: '', autoApprove: false }));
        })
        .catch((e) => setErr(e instanceof ApiError ? e.message : t.couldNotLoad));
    }, [t.couldNotLoad]),
  );

  const save = async (next: Share) => {
    if (!a) return;
    const before = a.share;
    setA({ ...a, share: next }); // show it at once, put it back if the server refuses
    try {
      const r = await api<{ share: Share }>('PATCH', `/associations/${a.id}/share`, next);
      setA((x) => (x ? { ...x, share: r.share } : x));
      setErr('');
    } catch (e) {
      setA((x) => (x ? { ...x, share: before } : x));
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    }
  };
  const leave = () =>
    Alert.alert(t.leaveQ, t.leaveBody, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.leave,
        style: 'destructive',
        onPress: async () => {
          try {
            await api('DELETE', `/associations/${a!.id}`);
            router.back();
          } catch (e) {
            setErr(e instanceof ApiError ? e.message : t.couldNotSave);
          }
        },
      },
    ]);

  return (
    <Screen>
      <BackBtn label={t.back} />
      <H1>{t.myGuruswami}</H1>
      <Sub>{t.mygSub}</Sub>
      <ErrorText>{err}</ErrorText>
      {card && <GuruProfileCard g={card} />}
      {a && (
        <>
          <Card>
            <Text style={{ color: C.ink, fontSize: 18, fontWeight: '700' }}>{t.progressSharing}</Text>
            {SHARE_KEYS.map((k) => {
              const [l, s] = shareLabel(t, k);
              return <SwitchRow key={k} label={l} sub={s} value={a.share[k]} onChange={(v) => save({ ...a.share, [k]: v })} />;
            })}
            <Btn title={t.stopAll} kind="ghost" onPress={() => save({ deeksha: false, pooja: false, niyamam: false, irumudi: false, history: false })} disabled={!SHARE_KEYS.some((k) => a.share[k])} />
            <Sub style={{ fontSize: 14 }}>{t.changesApply}</Sub>
          </Card>
          <Btn title={t.leaveGuru} kind="danger" onPress={leave} />
        </>
      )}
    </Screen>
  );
}
