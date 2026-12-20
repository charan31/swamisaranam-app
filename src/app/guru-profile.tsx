import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { ApiError, api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useT } from '../i18n';
import { loadGroup } from '../lib/guru';
import { GuruProfileCard } from '../components/GuruProfileCard';
import { BackBtn, Btn, Card, ErrorText, Field, H1, KV, Screen, Sub, SwitchRow } from '../components/ui';
import { C, SP } from '../lib/theme';

type Place = { id: string; name: string; district: string | null; state: string | null };
type Key = 'showPilgrimages' | 'showMemberCount' | 'appearInNearby';

/** What Swamis see when they look up this Guruswami, and the switches that control it. */
export default function GuruProfile() {
  const { me, reload } = useAuth();
  const { t } = useT();
  const g = me?.guru;
  const [intro, setIntro] = useState(g?.intro ?? '');
  const [over, setOver] = useState<Partial<Record<Key, boolean>>>({});
  const [members, setMembers] = useState(0);
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState('');
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    loadGroup()
      .then((gr) => setMembers(gr.members.length))
      .catch(() => {});
  }, []);

  // Suggest places from the list as the Guruswami types.
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    const s = q.trim();
    if (s.length < 2) {
      setPlaces(null);
      return;
    }
    timer.current = setTimeout(() => {
      api<Place[]>('GET', `/places?q=${encodeURIComponent(s)}`)
        .then(setPlaces)
        .catch(() => setPlaces([]));
    }, 250);
  }, [q]);

  if (!g) return null;
  const val = (k: Key) => over[k] ?? !!g[k];

  const patch = async (body: Record<string, unknown>) => {
    setErr('');
    setMsg('');
    await api('PATCH', '/guru/profile', body);
    await reload();
  };
  const toggle = async (k: Key, v: boolean) => {
    if (k === 'appearInNearby' && v && !g.placeSet) {
      setPicking(true);
      return;
    }
    setOver((o) => ({ ...o, [k]: v }));
    try {
      await patch({ [k]: v });
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    } finally {
      setOver((o) => ({ ...o, [k]: undefined }));
    }
  };
  const pickPlace = async (p: Place) => {
    try {
      await patch({ placeId: p.id, appearInNearby: true });
      setPicking(false);
      setQ('');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    }
  };
  const saveIntro = async () => {
    try {
      await patch({ intro: intro.trim() });
      setMsg(t.savedOk);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    }
  };

  return (
    <Screen>
      <BackBtn label={t.toolkit} />
      <H1>{t.publicProfile}</H1>
      <Sub>{t.publicProfileSub}</Sub>
      <GuruProfileCard
        g={{
          code: g.code,
          name: me?.displayName || t.guruswami,
          location: g.location ?? '',
          intro: g.intro ?? '',
          pilgrimages: val('showPilgrimages') ? g.pilgrimageCount : undefined,
          sinceYear: val('showPilgrimages') ? g.firstPilgrimYear ?? undefined : undefined,
          members: val('showMemberCount') ? members : undefined,
          autoApprove: !!g.autoApprove,
        }}
      />
      <ErrorText>{err}</ErrorText>

      <Card>
        <Text style={styles.h2}>{t.whatToShow}</Text>
        <SwitchRow label={t.showPil} value={val('showPilgrimages')} onChange={(v) => toggle('showPilgrimages', v)} />
        <SwitchRow label={t.showCnt} value={val('showMemberCount')} onChange={(v) => toggle('showMemberCount', v)} />
        <SwitchRow label={t.nearbySearch} sub={t.nearbySub} value={val('appearInNearby')} onChange={(v) => toggle('appearInNearby', v)} />
      </Card>

      <Card>
        <Text style={styles.h2}>{t.yourPlace}</Text>
        <KV k={t.location} v={g.location || t.notSet} />
        {!picking ? (
          <Btn title={g.placeSet ? t.changePlace : t.choosePlace} kind="ghost" onPress={() => setPicking(true)} />
        ) : (
          <>
            <Sub style={{ fontSize: 14 }}>{t.placeSub}</Sub>
            <Field label={t.cityArea} value={q} onChangeText={setQ} autoCorrect={false} autoFocus />
            {places?.length === 0 && <Sub>{t.noPlaceMatch}</Sub>}
            {places?.map((p) => (
              <Pressable key={p.id} accessibilityRole="button" onPress={() => pickPlace(p)} style={({ pressed }) => [styles.place, pressed && { opacity: 0.8 }]}>
                <Text style={styles.body}>
                  {p.name}
                  {p.state ? `, ${p.state}` : ''}
                </Text>
              </Pressable>
            ))}
            <Btn
              title={t.cancel}
              kind="ghost"
              onPress={() => {
                setPicking(false);
                setQ('');
              }}
            />
          </>
        )}
      </Card>

      <Card>
        <Field label={t.introduction} value={intro} onChangeText={setIntro} maxLength={300} multiline style={{ minHeight: 96, paddingTop: 12, textAlignVertical: 'top' }} />
        {!!msg && <Text style={styles.ok}>{msg}</Text>}
        <Btn title={t.saveIntro} kind="ghost" disabled={intro.trim() === (g.intro ?? '')} onPress={saveIntro} />
      </Card>
      <Sub style={{ fontSize: 13 }}>{t.neverPublic}</Sub>
    </Screen>
  );
}

const styles = StyleSheet.create({
  h2: { color: C.ink, fontSize: 18, fontWeight: '700' },
  body: { color: C.ink, fontSize: 16, lineHeight: 23 },
  ok: { color: C.ok, fontSize: 14 },
  place: { minHeight: 48, justifyContent: 'center', borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: SP.md },
});
