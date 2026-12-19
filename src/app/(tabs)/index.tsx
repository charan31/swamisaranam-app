import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { ApiError, api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Btn, Card, Chip, ErrorText, H1, Screen, Sub } from '../../components/ui';
import { C, SP } from '../../lib/theme';

type Item = { id: string; category: string; titleTe: string; titleEn: string; textTe: string; textEn: string; transliteration: string; meaningTe: string; source: string };
type Today = { date: string; festival: string | null; items: Record<string, Item | null>; favourites: string[] };

const ORDER = ['SARANAM', 'THOUGHT', 'STORY', 'TATTVAM', 'BHAJAN', 'TRIVIA'];
const LABEL: Record<string, string> = { SARANAM: 'Today’s Saranam', THOUGHT: 'Thought', STORY: 'Story', TATTVAM: 'Tattvam', BHAJAN: 'Bhajan', TRIVIA: 'Trivia' };

export default function Home() {
  const { me, signOut } = useAuth();
  const [data, setData] = useState<Today | null>(null);
  const [favs, setFavs] = useState<Set<string>>(new Set());
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const d = await api<Today>('GET', '/content/today');
      setData(d);
      setFavs(new Set(d.favourites));
      setErr('');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Could not load today’s content.');
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const toggleFav = async (id: string) => {
    const on = favs.has(id);
    const next = new Set(favs);
    on ? next.delete(id) : next.add(id);
    setFavs(next);
    try {
      await api(on ? 'DELETE' : 'PUT', `/favourites/${id}`);
    } catch {
      setFavs(favs); // put it back
    }
  };

  const items = data ? ORDER.map((k) => data.items[k]).filter((x): x is Item => !!x) : [];
  const te = me?.language !== 'en';

  return (
    <Screen onRefresh={load} refreshing={busy}>
      <H1>Welcome{me?.displayName ? `, ${me.displayName}` : ''}</H1>
      {!!data?.festival && <Chip text={data.festival} tone="gold" />}
      <ErrorText>{err}</ErrorText>
      {data && items.length === 0 && (
        <Card>
          <Sub>No content is published for today yet. Pull down to refresh.</Sub>
        </Card>
      )}
      {items.map((it, i) => (
        <ContentCard key={it.id} item={it} hero={it.category === 'SARANAM'} te={te} saved={favs.has(it.id)} onSave={() => toggleFav(it.id)} first={i === 0} />
      ))}
      <Card>
        <Text style={styles.cat}>Account</Text>
        <Text style={styles.title}>{me?.displayName}{me?.city ? ` · ${me.city}` : ''}</Text>
        <Sub>{me?.phone}{me?.role && me.role !== 'SWAMI' ? ` · ${me.role === 'ADMIN' ? 'Administrator' : 'Guruswami'}` : ''}</Sub>
        <Btn title="Sign out" kind="ghost" onPress={() => Alert.alert('Sign out?', 'You will need a new code to sign in again.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign out', style: 'destructive', onPress: () => signOut() }])} />
      </Card>
    </Screen>
  );
}

function ContentCard({ item, hero, te, saved, onSave }: { item: Item; hero: boolean; te: boolean; saved: boolean; onSave: () => void; first: boolean }) {
  const [open, setOpen] = useState(hero);
  const title = (te ? item.titleTe || item.titleEn : item.titleEn || item.titleTe) || '';
  const text = (te ? item.textTe || item.textEn : item.textEn || item.textTe) || '';
  const second = te ? item.textEn : item.textTe;
  const [counted, setCounted] = useState(false);

  const expand = () => {
    setOpen((o) => !o);
    if (!counted) {
      setCounted(true);
      api('POST', `/content/${item.id}/engage`, { kind: 'READ' }).catch(() => {});
    }
  };
  const share = async () => {
    try {
      const r = await Share.share({ message: [title, text, item.source ? `Source: ${item.source}` : ''].filter(Boolean).join('\n\n') });
      if (r.action === Share.sharedAction) api('POST', `/content/${item.id}/engage`, { kind: 'SHARE' }).catch(() => {});
    } catch {}
  };

  return (
    <Card style={hero ? { borderColor: C.gold, backgroundColor: C.soft } : undefined}>
      <Text style={styles.cat}>{LABEL[item.category] ?? item.category}</Text>
      {!!title && <Text style={hero ? styles.heroTitle : styles.title}>{title}</Text>}
      {open ? (
        <>
          <Text style={styles.body}>{text}</Text>
          {!!item.transliteration && <Text style={styles.sub}>{item.transliteration}</Text>}
          {!!second && second !== text && <Text style={styles.sub}>{second}</Text>}
          {!!item.meaningTe && <Text style={styles.sub}>{item.meaningTe}</Text>}
          {!!item.source && <Text style={styles.src}>Source: {item.source}</Text>}
        </>
      ) : (
        <Text style={styles.body} numberOfLines={2}>
          {text}
        </Text>
      )}
      <View style={styles.row}>
        {!hero && (
          <Pressable accessibilityRole="button" onPress={expand} style={styles.act}>
            <Text style={styles.actText}>{open ? 'Show less' : 'Read'}</Text>
          </Pressable>
        )}
        <Pressable accessibilityRole="button" accessibilityState={{ selected: saved }} onPress={onSave} style={styles.act}>
          <Text style={[styles.actText, saved && { color: C.gold }]}>{saved ? 'Saved' : 'Save'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={share} style={styles.act}>
          <Text style={styles.actText}>Share</Text>
        </Pressable>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  cat: { color: C.saffron, fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  heroTitle: { color: C.ink, fontSize: 24, fontWeight: '700', lineHeight: 32 },
  title: { color: C.ink, fontSize: 19, fontWeight: '600', lineHeight: 26 },
  body: { color: C.ink, fontSize: 17, lineHeight: 28 },
  sub: { color: C.muted, fontSize: 15, lineHeight: 24 },
  src: { color: C.muted, fontSize: 13 },
  row: { flexDirection: 'row', gap: SP.sm, marginTop: SP.xs },
  act: { minHeight: 44, paddingHorizontal: SP.md, justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: C.line },
  actText: { color: C.saffron, fontSize: 15, fontWeight: '600' },
});
