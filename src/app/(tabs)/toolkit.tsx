import React, { useCallback, useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ApiError, api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useT } from '../../i18n';
import { ago, dropGroupCache, loadGroup, type Group, type GuruLink, type Notif } from '../../lib/guru';
import { Btn, Card, Chip, ErrorText, H1, Screen, Sub, SwitchRow } from '../../components/ui';
import { C, SP } from '../../lib/theme';

/** The Guruswami's home: their code, join requests, recent updates and links to everything else. */
export default function Toolkit() {
  const { me, reload } = useAuth();
  const { t } = useT();
  const [group, setGroup] = useState<Group | null>(null);
  const [notifs, setNotifs] = useState<Notif[]>([]);
  const [eventCount, setEventCount] = useState(0);
  const [auto, setAuto] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(
    async (force = false) => {
      setBusy(true);
      try {
        const [g, n, ev] = await Promise.all([loadGroup(force), api<Notif[]>('GET', '/guru/notifications?limit=30'), api<unknown[]>('GET', '/guru/events')]);
        setGroup(g);
        setNotifs(n);
        setEventCount(ev.length);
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

  const decide = async (r: GuruLink, ok: boolean) => {
    try {
      await api('POST', `/guru/associations/${r.id}/${ok ? 'accept' : 'decline'}`);
      dropGroupCache();
      await load(true);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    }
  };

  const autoOn = auto ?? !!me?.guru?.autoApprove;
  const setAutoApprove = async (v: boolean) => {
    setAuto(v);
    try {
      await api('PATCH', '/guru/profile', { autoApprove: v });
      await reload();
      setAuto(null);
    } catch (e) {
      setAuto(!v);
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    }
  };

  const members = group?.members ?? [];
  const requests = group?.requests ?? [];
  const activeN = members.filter((m) => m.share.deeksha && m.summary?.deeksha).length;
  const unread = notifs.filter((n) => !n.read).length;
  const code = me?.guru?.code ?? '';

  const stats: [string, number, Href | null][] = [
    [t.stSwamis, members.length, '/guru-members'],
    [t.stActive, activeN, { pathname: '/guru-members', params: { f: 'active' } }],
    [t.stRequests, requests.length, null], // the requests are further down this screen
    [t.stEvents, eventCount, '/manage-events'],
  ];
  const links: [string, React.ComponentProps<typeof Ionicons>['name'], Href][] = [
    [t.mySwamis, 'people-outline', '/guru-members'],
    [t.groupProgress, 'stats-chart-outline', '/guru-group'],
    [t.publicProfile, 'person-circle-outline', '/guru-profile'],
    [t.events, 'calendar-outline', '/manage-events'],
    [t.irumudiChecklist, 'checkbox-outline', '/guru-irumudi'],
  ];

  return (
    <Screen onRefresh={() => load(true)} refreshing={busy}>
      <H1>{t.toolkit}</H1>
      <Sub>
        {me?.displayName} · {t.verifiedGuru}
      </Sub>
      <ErrorText>{err}</ErrorText>

      {/* Code */}
      <Card>
        <Sub style={{ fontSize: 14 }}>{t.guruswamiCodeLabel}</Sub>
        <Text selectable style={styles.code}>
          {code}
        </Text>
        {me?.guru?.active === false && <Text style={styles.warn}>{t.deactivatedByAdmin}</Text>}
        <Sub style={{ fontSize: 13 }}>{t.codeNote}</Sub>
        <Btn title={t.shareCode} kind="ghost" onPress={() => Share.share({ message: t.shareCodeText(code) }).catch(() => {})} />
      </Card>

      {/* Counts */}
      <View style={styles.grid}>
        {stats.map(([label, n, href]) => (
          <Pressable key={label} accessibilityRole={href ? 'button' : 'text'} accessibilityLabel={`${label}: ${n}`} onPress={href ? () => router.push(href) : undefined} style={({ pressed }) => [styles.stat, pressed && { opacity: 0.8 }]}>
            <Text style={styles.statN}>{n}</Text>
            <Text style={styles.statL}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Sub style={{ fontSize: 13 }}>{t.statsNote}</Sub>

      {/* Join requests */}
      <Text style={styles.h2}>{t.joinRequests}</Text>
      <Card>
        <SwitchRow label={t.autoApprove} sub={t.autoApproveSub} value={autoOn} onChange={setAutoApprove} />
      </Card>
      {requests.length === 0 ? (
        <Sub>{t.noRequests}</Sub>
      ) : (
        requests.map((r) => (
          <Card key={r.id}>
            <Text style={styles.name}>
              {r.swami.name}
              {r.swami.city ? ` · ${r.swami.city}` : ''}
            </Text>
            <Sub style={{ fontSize: 14 }}>{t.wantsToJoin}</Sub>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Btn title={t.accept} onPress={() => decide(r, true)} />
              </View>
              <View style={{ flex: 1 }}>
                <Btn title={t.decline} kind="ghost" onPress={() => decide(r, false)} />
              </View>
            </View>
          </Card>
        ))
      )}

      {/* Recent activity */}
      <View style={styles.rowBetween}>
        <Text style={styles.h2}>{t.recentActivity}</Text>
        {unread > 0 && <Chip text={t.newN(unread)} tone="gold" />}
      </View>
      {notifs.length === 0 ? (
        <Sub>{t.noActivity}</Sub>
      ) : (
        notifs.slice(0, 3).map((n) => (
          <Card key={n.id}>
            <Text style={[styles.body, !n.read && { fontWeight: '700' }]}>{n.text}</Text>
            <Sub style={{ fontSize: 13 }}>{ago(n.createdAt, t)}</Sub>
          </Card>
        ))
      )}
      <Btn title={t.allNotifications} kind="ghost" onPress={() => router.push('/guru-notifications')} />

      {/* Everything else */}
      <Text style={styles.h2}>{t.manage}</Text>
      <Card style={{ paddingVertical: SP.xs }}>
        {links.map(([label, icon, href], i) => (
          <Pressable key={label} accessibilityRole="button" onPress={() => router.push(href)} style={[styles.link, i > 0 && styles.linkLine]}>
            <Ionicons name={icon} size={22} color={C.saffron} />
            <Text style={[styles.body, { flex: 1 }]}>{label}</Text>
            <Ionicons name="chevron-forward" size={18} color={C.muted} />
          </Pressable>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  code: { color: C.saffron, fontSize: 30, fontWeight: '700', letterSpacing: 2, fontVariant: ['tabular-nums'] },
  warn: { color: C.err, fontSize: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SP.sm },
  stat: { flexGrow: 1, flexBasis: '45%', backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 16, padding: SP.lg },
  statN: { color: C.ink, fontSize: 30, fontWeight: '700' },
  statL: { color: C.muted, fontSize: 14 },
  h2: { color: C.ink, fontSize: 20, fontWeight: '700', marginTop: SP.sm },
  name: { color: C.ink, fontSize: 17, fontWeight: '700' },
  body: { color: C.ink, fontSize: 16, lineHeight: 23 },
  row: { flexDirection: 'row', gap: SP.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SP.sm },
  link: { flexDirection: 'row', alignItems: 'center', gap: SP.md, minHeight: 52 },
  linkLine: { borderTopWidth: 1, borderTopColor: C.line },
});
