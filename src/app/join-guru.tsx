import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useAuth } from '../lib/auth';
import { CityField } from '../components/CityField';
import { router } from 'expo-router';
import { ApiError, api } from '../lib/api';
import { useT } from '../i18n';
import { GuruCodeField } from '../components/GuruCodeField';
import { ALL_SHARED, SHARE_KEYS, shareLabel, type GuruCard, type Share } from '../lib/profile';
import { GuruProfileCard } from '../components/GuruProfileCard';
import { BackBtn, Btn, Card, ErrorText, H1, Label, Screen, Segments, Sub, SwitchRow } from '../components/ui';
import { C, SP } from '../lib/theme';

const RADII = [5, 10, 25, 50, 100];

/** Find a Guruswami by code or near a place, choose what to share, and ask to join. */
export default function JoinGuru() {
  const { t } = useT();
  const { me } = useAuth();
  const [mode, setMode] = useState<'code' | 'near'>('code');
  const [code, setCode] = useState('');
  const [notFound, setNotFound] = useState(false);
  // Near me starts from the Swami's own profile city. Any other city can be picked from the suggestions.
  const [place, setPlace] = useState(me?.city ?? '');
  const [placeId, setPlaceId] = useState<string | null>(me?.placeId ?? null);
  const [radius, setRadius] = useState(25);
  const [results, setResults] = useState<{ origin: string; km: number; list: GuruCard[] } | null>(null);
  const [picked, setPicked] = useState<GuruCard | null>(null);
  const [share, setShare] = useState<Share>(ALL_SHARED);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const findByCode = async () => {
    const c = code.trim().toUpperCase();
    if (!c) return;
    setBusy(true);
    setErr('');
    setNotFound(false);
    try {
      setPicked(await api<GuruCard>('GET', `/gurus/lookup?code=${encodeURIComponent(c)}`));
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setNotFound(true);
      else setErr(e instanceof ApiError ? e.message : t.couldNotLoad);
    } finally {
      setBusy(false);
    }
  };
  const search = async (km = radius, id = placeId) => {
    const q = place.trim();
    if (!id && q.length < 2) return;
    setBusy(true);
    setErr('');
    try {
      const where = id ? `placeId=${id}` : `place=${encodeURIComponent(q)}`;
      const r = await api<{ origin: { name: string }; radiusKm: number; results: GuruCard[] }>('GET', `/gurus/nearby?${where}&radiusKm=${km}`);
      setResults({ origin: r.origin.name, km: r.radiusKm, list: r.results });
    } catch (e) {
      setResults(null);
      setErr(e instanceof ApiError ? e.message : t.couldNotLoad);
    } finally {
      setBusy(false);
    }
  };
  const join = async () => {
    if (!picked) return;
    setBusy(true);
    setErr('');
    try {
      await api('POST', '/associations', { code: picked.code, via: mode === 'near' ? 'NEARBY' : 'CODE', share });
      router.back();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
      setBusy(false);
    }
  };

  if (picked) {
    return (
      <Screen>
        <BackBtn label={t.back} />
        <H1>{t.joinTitle}</H1>
        <GuruProfileCard g={picked} />
        <Card>
          <Text style={styles.cardTitle}>{t.whatShare}</Text>
          {SHARE_KEYS.map((k) => {
            const [l, s] = shareLabel(t, k);
            return <SwitchRow key={k} label={l} sub={s} value={share[k]} onChange={(v) => setShare({ ...share, [k]: v })} />;
          })}
          <Sub style={{ fontSize: 14 }}>{picked.autoApprove ? t.autoNote : t.shareNote}</Sub>
        </Card>
        <ErrorText>{err}</ErrorText>
        <Btn title={picked.autoApprove ? t.join : t.sendRequest} onPress={join} loading={busy} />
        <Btn title={t.back} kind="ghost" onPress={() => setPicked(null)} />
      </Screen>
    );
  }

  return (
    <Screen>
      <BackBtn label={t.back} />
      <H1>{t.joinTitle}</H1>
      <Segments
        label={t.findGuru}
        value={mode}
        onChange={(m) => {
          setMode(m);
          setErr('');
          // With a city already known, show the Guruswamis near it at once.
          if (m === 'near' && !results && (placeId || place.trim().length >= 2)) search();
        }}
        options={[
          { id: 'code', label: t.byCode },
          { id: 'near', label: t.nearMe },
        ]}
      />
      {mode === 'code' ? (
        <>
          <Sub>{t.enterCodeSub}</Sub>
          <Card>
            <GuruCodeField label={t.guruCode} value={code} onChange={setCode} onSubmit={findByCode} />
            <Btn title={t.find} onPress={findByCode} loading={busy} disabled={code.length < 8} />
          </Card>
          {notFound && <Text style={styles.warn}>{t.notFoundCode}</Text>}
        </>
      ) : (
        <>
          <Sub>{t.nearSub}</Sub>
          <Card>
            <CityField
              label={t.cityArea}
              value={place}
              placeId={placeId}
              onChange={(c, id) => {
                setPlace(c);
                setPlaceId(id);
                if (id) search(radius, id); // a picked city searches straight away
              }}
            />
            <Label>{t.within}</Label>
            <Segments
              label={t.within}
              value={radius}
              onChange={(r) => {
                setRadius(r);
                if (results) search(r);
              }}
              options={RADII.map((r) => ({ id: r, label: `${r} km` }))}
            />
            <Btn title={t.search} onPress={() => search()} loading={busy} disabled={!placeId && place.trim().length < 2} />
          </Card>
          {results && (
            <>
              <Text accessibilityRole="header" style={styles.section}>
                {t.nearResults(results.list.length, results.km, results.origin)}
              </Text>
              {results.list.length === 0 && <Sub>{t.noneNearby}</Sub>}
              {results.list.map((g) => (
                <Pressable key={g.code} accessibilityRole="button" onPress={() => setPicked(g)} style={styles.result}>
                  <Text style={styles.cardTitle}>{g.name}</Text>
                  <Sub style={{ fontSize: 14 }}>
                    {g.location}
                    {g.withinKm ? ` · ${t.aboutKm(g.withinKm)}` : ''}
                  </Sub>
                  <Text style={styles.verified}>{t.verifiedGuru}</Text>
                </Pressable>
              ))}
            </>
          )}
        </>
      )}
      <ErrorText>{err}</ErrorText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cardTitle: { color: C.ink, fontSize: 17, fontWeight: '700' },
  warn: { color: C.warn, fontSize: 15, fontWeight: '600' },
  section: { color: C.muted, fontSize: 13, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginTop: SP.sm },
  result: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 16, padding: SP.lg, gap: 4 },
  verified: { color: C.gold, fontSize: 13, fontWeight: '600' },
});
