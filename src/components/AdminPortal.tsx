import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ApiError, api } from '../lib/api';
import { useT } from '../i18n';
import { catName, contentStatus, day, isOpen, type AdminGuru, type Application, type ContentItem, type ContentStatus } from '../lib/admin';
import { fmtDay } from '../lib/profile';
import { todayLocal } from '../lib/dates';
import { Btn, Card, Chip, ErrorText, H1, KV, Screen, Segments, Sub } from './ui';
import { C, SP } from '../lib/theme';

type Tab = 'apps' | 'gurus' | 'content';
type Sched = { date: string; festival: string | null; picks: Record<string, { id: string; title: string } | null> };
type Eng = { contentId: string; kind: 'LISTEN' | 'READ' | 'SHARE'; total: number };

/** The administrator's Admin tab: Guruswami applications, Guruswami codes and daily content. */
export function AdminPortal() {
  const { t, te } = useT();
  const [tab, setTab] = useState<Tab>('apps');
  const [apps, setApps] = useState<Application[]>([]);
  const [gurus, setGurus] = useState<AdminGuru[]>([]);
  const [items, setItems] = useState<ContentItem[]>([]);
  const [sched, setSched] = useState<Sched[]>([]);
  const [eng, setEng] = useState<Eng[]>([]);
  const [cf, setCf] = useState<'ALL' | ContentStatus>('ALL');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const [a, g, c, s, e] = await Promise.all([
        api<Application[]>('GET', '/admin/applications'),
        api<AdminGuru[]>('GET', '/admin/gurus'),
        api<ContentItem[]>('GET', '/admin/content'),
        api<Sched[]>('GET', '/admin/content/schedule?days=7').catch(() => [] as Sched[]),
        api<Eng[]>('GET', '/admin/content/engagement').catch(() => [] as Eng[]),
      ]);
      setApps(a);
      setGurus(g);
      setItems(c);
      setSched(s);
      setEng(e);
      setErr('');
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : t.couldNotLoad);
    } finally {
      setBusy(false);
    }
  }, [t.couldNotLoad]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const toggleGuru = (g: AdminGuru) => {
    const run = async () => {
      try {
        await api('POST', `/admin/gurus/${g.userId}/${g.active ? 'deactivate' : 'reactivate'}`, g.active ? { note: 'Deactivated by an administrator' } : undefined);
        await load();
      } catch (x) {
        setErr(x instanceof ApiError ? x.message : t.couldNotSave);
      }
    };
    if (!g.active) return run();
    Alert.alert(t.deactivateQ, t.deactivateBody, [
      { text: t.cancel, style: 'cancel' },
      { text: t.deactivateCode, style: 'destructive', onPress: run },
    ]);
  };

  const newDraft = async () => {
    try {
      const c = await api<ContentItem>('POST', '/admin/content', { category: 'SARANAM', publishFrom: todayLocal() });
      router.push({ pathname: '/admin-content', params: { id: c.id } });
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : t.couldNotSave);
    }
  };

  const open = apps.filter((a) => isOpen(a.status));
  const closed = apps.filter((a) => !isOpen(a.status));
  const appStatus = (a: Application) => (a.status === 'SUBMITTED' ? t.underReview : a.status === 'MORE_INFO' ? t.needsMoreInfo : a.status === 'APPROVED' ? t.approved : t.rejected);
  const appRow = (a: Application) => (
    <Pressable key={a.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/admin-application', params: { id: a.id } })} style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}>
      <View style={styles.rowBetween}>
        <Text style={[styles.name, { flex: 1 }]}>{a.fullName}</Text>
        <Chip text={appStatus(a)} tone={a.status === 'APPROVED' ? 'ok' : a.status === 'REJECTED' ? 'bad' : 'gold'} />
      </View>
      <Sub style={{ fontSize: 14 }}>
        {a.location} · {t.pilDeclared(a.pilgrimageCount)}
      </Sub>
    </Pressable>
  );

  const shown = items.filter((c) => cf === 'ALL' || c.status === cf);
  const total = (k: Eng['kind']) => eng.filter((e) => e.kind === k).reduce((n, e) => n + e.total, 0);

  return (
    <Screen onRefresh={load} refreshing={busy}>
      <H1>{t.tabAdmin}</H1>
      <Sub>{t.adminSub}</Sub>
      <Segments
        label={t.tabAdmin}
        value={tab}
        onChange={setTab}
        options={[
          { id: 'apps', label: open.length ? `${t.aApps} (${open.length})` : t.aApps },
          { id: 'gurus', label: t.aGurus },
          { id: 'content', label: t.aContent },
        ]}
      />
      <Btn title={t.manageEvents} kind="ghost" onPress={() => router.push('/manage-events')} />
      <ErrorText>{err}</ErrorText>

      {tab === 'apps' && (
        <>
          {apps.length === 0 && !busy && <Sub>{t.noApps}</Sub>}
          {open.length > 0 && <Text style={styles.h2}>{t.waitingDecision}</Text>}
          {open.map(appRow)}
          {closed.length > 0 && <Text style={styles.h2}>{t.decided}</Text>}
          {closed.map(appRow)}
        </>
      )}

      {tab === 'gurus' && (
        <>
          <Sub style={{ fontSize: 14 }}>{t.gurusSub}</Sub>
          {gurus.length === 0 && !busy && <Sub>{t.noGurus}</Sub>}
          {gurus.map((g) => (
            <Card key={g.userId}>
              <View style={styles.rowBetween}>
                <Text style={[styles.name, { flex: 1 }]}>{g.name}</Text>
                <Chip text={g.active ? t.codeActive : t.codeOff} tone={g.active ? 'ok' : 'bad'} />
              </View>
              <Sub style={{ fontSize: 14 }}>
                {g.location} · {t.nSwamis(g.members)}
              </Sub>
              <Text selectable style={styles.code}>
                {g.code}
              </Text>
              <Btn title={g.active ? t.deactivateCode : t.activateCode} kind={g.active ? 'danger' : 'ghost'} onPress={() => toggleGuru(g)} />
            </Card>
          ))}
        </>
      )}

      {tab === 'content' && (
        <>
          <Text style={styles.h2}>{t.next7}</Text>
          <Card>
            {sched.map((d) => (
              <View key={d.date} style={styles.schedRow}>
                <Text style={[styles.body, { fontWeight: '700' }]}>
                  {fmtDay(d.date, t)}
                  {d.festival ? ` · ${d.festival}` : ''}
                </Text>
                <Sub style={{ fontSize: 13 }}>
                  {catName('SARANAM', t)}: {d.picks.SARANAM?.title || t.none} · {catName('STORY', t)}: {d.picks.STORY?.title || t.none}
                </Sub>
              </View>
            ))}
            <Sub style={{ fontSize: 13 }}>{t.scheduleRule}</Sub>
          </Card>

          <Text style={styles.h2}>{t.engagement}</Text>
          <Card>
            <KV k={t.listened} v={total('LISTEN')} />
            <KV k={t.readN} v={total('READ')} />
            <KV k={t.sharedN} v={total('SHARE')} />
            <Sub style={{ fontSize: 13 }}>{t.engagementNote}</Sub>
          </Card>

          <View style={styles.rowBetween}>
            <Text style={styles.h2}>{t.aContent}</Text>
          </View>
          <Btn title={t.newDraft} onPress={newDraft} />
          <Segments
            label={t.status}
            value={cf}
            onChange={setCf}
            options={[
              { id: 'ALL', label: t.fAll },
              { id: 'DRAFT', label: t.sDraft },
              { id: 'IN_REVIEW', label: t.sReview },
              { id: 'APPROVED', label: t.sApproved },
              { id: 'WITHDRAWN', label: t.sWithdrawn },
            ]}
          />
          {shown.length === 0 && !busy && <Sub>{t.noContentItems}</Sub>}
          {shown.map((c) => (
            <Pressable key={c.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/admin-content', params: { id: c.id } })} style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}>
              <View style={styles.tags}>
                <Chip text={contentStatus(t, c.status)} tone={c.status === 'APPROVED' ? 'ok' : c.status === 'IN_REVIEW' ? 'gold' : 'muted'} />
                <Chip text={catName(c.category, t)} />
              </View>
              <Text style={styles.name}>{(te ? c.titleTe || c.titleEn : c.titleEn || c.titleTe) || t.untitled}</Text>
              <Sub style={{ fontSize: 13 }}>
                {t.fromD(fmtDay(day(c.publishFrom), t))}
                {c.expireOn ? ` · ${fmtDay(day(c.expireOn), t)}` : ` · ${t.evergreen}`}
                {c.festival ? ` · ${c.festival}` : ''}
              </Sub>
            </Pressable>
          ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 16, padding: SP.lg, gap: SP.sm },
  h2: { color: C.ink, fontSize: 18, fontWeight: '700', marginTop: SP.sm },
  name: { color: C.ink, fontSize: 17, fontWeight: '700' },
  body: { color: C.ink, fontSize: 15, lineHeight: 22 },
  code: { color: C.saffron, fontSize: 18, fontWeight: '700', letterSpacing: 1.5 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SP.sm },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: SP.sm },
  schedRow: { gap: 2, paddingBottom: SP.sm, borderBottomWidth: 1, borderBottomColor: C.line },
});
