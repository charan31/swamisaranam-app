import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ApiError } from '../lib/api';
import { useT } from '../i18n';
import { initials, loadGroup, type Member } from '../lib/guru';
import { titleFor } from '../lib/profile';
import { BackBtn, Chip, ErrorText, Field, H1, Screen, Segments, Sub } from '../components/ui';
import { C, SP } from '../lib/theme';

type Filter = 'all' | 'active' | 'none' | 'hidden';

/** The Swamis linked to this Guruswami, with what each one shares. */
export default function GuruMembers() {
  const { t } = useT();
  const params = useLocalSearchParams<{ f?: string }>();
  const [members, setMembers] = useState<Member[]>([]);
  const [q, setQ] = useState('');
  const [f, setF] = useState<Filter>(params.f === 'active' ? 'active' : 'all');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(
    async (force = false) => {
      setBusy(true);
      try {
        setMembers((await loadGroup(force)).members);
        setErr('');
      } catch (e) {
        setErr(e instanceof ApiError ? e.message : t.couldNotLoad);
      } finally {
        setBusy(false);
      }
    },
    [t.couldNotLoad],
  );
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return members.filter((m) => {
      const d = m.summary?.deeksha;
      const ok = f === 'all' || (f === 'hidden' && !m.share.deeksha) || (f === 'active' && m.share.deeksha && !!d) || (f === 'none' && m.share.deeksha && !d);
      return ok && (!s || m.swami.name.toLowerCase().includes(s));
    });
  }, [members, q, f]);

  return (
    <Screen onRefresh={() => load(true)} refreshing={busy}>
      <BackBtn label={t.toolkit} />
      <H1>{t.mySwamis}</H1>
      <ErrorText>{err}</ErrorText>
      {members.length > 0 && (
        <>
          <Field label={t.searchSwamis} value={q} onChangeText={setQ} autoCorrect={false} returnKeyType="search" />
          <Segments
            label={t.mySwamis}
            value={f}
            onChange={setF}
            options={[
              { id: 'all', label: t.fAll },
              { id: 'active', label: t.fActive },
              { id: 'none', label: t.fNone },
              { id: 'hidden', label: t.fHidden },
            ]}
          />
        </>
      )}
      {members.length === 0 && !busy && <Sub>{t.noSwamisYet}</Sub>}
      {members.length > 0 && list.length === 0 && <Sub>{t.noMatch}</Sub>}
      {list.map((m) => {
        const d = m.summary?.deeksha;
        const n = m.summary?.niyamamToday;
        const head = !m.share.deeksha ? t.progressHidden : d ? t.deekshaN(d.number, d.title || titleFor(d.number, t) || '') : t.notInDeeksha;
        return (
          <Pressable
            key={m.id}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/guru-member', params: { id: m.id } })}
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
          >
            <View style={styles.row}>
              <View style={styles.avatar} importantForAccessibility="no" accessibilityElementsHidden>
                <Text style={styles.avatarText}>{initials(m.swami.name)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{m.swami.name}</Text>
                <Sub style={{ fontSize: 14 }}>{head}</Sub>
              </View>
              {!!d && <Chip text={t.dayN(d.dayNumber)} tone="gold" />}
            </View>
            {!!d && (n || m.summary?.poojaToday) && (
              <View style={styles.tags}>
                {!!n && n.total > 0 && <Sub style={{ fontSize: 13 }}>{t.niyamaluToday(n.done, n.total)}</Sub>}
                {m.summary?.poojaToday && <Chip text={t.poojaDoneTag} tone="ok" />}
              </View>
            )}
            {!!d && !!n && n.total > 0 && (
              <View style={styles.bar}>
                <View style={[styles.fill, { width: `${Math.round((100 * n.done) / n.total)}%` }]} />
              </View>
            )}
          </Pressable>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 16, padding: SP.lg, gap: SP.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: SP.md },
  tags: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: SP.sm },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: C.saffron, fontSize: 16, fontWeight: '700' },
  name: { color: C.ink, fontSize: 17, fontWeight: '700' },
  bar: { height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: C.saffron },
});
