import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ApiError, api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useT } from '../i18n';
import { ago, type Notif } from '../lib/guru';
import { notifLook as look, type Icon } from '../lib/notif';
import { BackBtn, ErrorText, H1, Screen, Sub } from '../components/ui';
import { C, SP } from '../lib/theme';

/**
 * Everyone's notifications, opened from the bell on Home. A Swami hears about new events near them or from their
 * Guruswami, and the answer to a join request; a Guruswami hears about their Swamis. A notification is marked read
 * when it is opened (tapped). The bar above the list marks them all read, or clears them all.
 */
export default function Notifications() {
  const { t } = useT();
  const { me } = useAuth();
  const [list, setList] = useState<Notif[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setBusy(true);
    try {
      setList(await api<Notif[]>('GET', '/me/notifications?limit=100'));
      setErr('');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotLoad);
    } finally {
      setBusy(false);
    }
  }, [t.couldNotLoad]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const guru = me?.role === 'GURUSWAMI';
  const target = (n: Notif): Href | null => {
    // A Swami finds events in Community; a Guruswami (who has no Community tab) on Home.
    if (n.type === 'EVENT_POSTED') return me?.role === 'SWAMI' ? '/community' : '/';
    if (n.type === 'JOIN_ACCEPTED' || n.type === 'JOIN_DECLINED') return '/my-guru';
    return guru ? '/guru-members' : null;
  };
  const unread = list?.filter((n) => !n.read).length ?? 0;

  // Shown read at once; the server is told in the background.
  const markRead = (ids: string[]) => setList((l) => l && l.map((x) => (ids.includes(x.id) ? { ...x, read: true } : x)));

  const open = (n: Notif) => {
    if (!n.read) {
      markRead([n.id]);
      api('POST', `/me/notifications/${n.id}/read`).catch(() => {});
    }
    const to = target(n);
    if (to) router.push(to);
  };

  const readAll = async () => {
    const ids = (list ?? []).filter((n) => !n.read).map((n) => n.id);
    markRead(ids);
    try {
      await api('POST', '/me/notifications/read');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
      load();
    }
  };

  const clearAll = () =>
    Alert.alert(t.clearAllQ, t.clearAllSub, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.clearAll,
        style: 'destructive',
        onPress: async () => {
          try {
            await api('DELETE', '/me/notifications');
            setList([]);
          } catch (e) {
            setErr(e instanceof ApiError ? e.message : t.couldNotSave);
          }
        },
      },
    ]);

  return (
    <Screen onRefresh={load} refreshing={busy && !!list}>
      <BackBtn label={t.back} />
      <H1>{t.notifications}</H1>
      {!!list?.length && (
        <View style={styles.bar}>
          <Text style={styles.unread}>{unread > 0 ? t.unreadN(unread) : ''}</Text>
          <View style={styles.actions}>
            {unread > 0 && <Action icon="checkmark-done" label={t.markAllRead} onPress={readAll} />}
            <Action icon="trash-outline" label={t.clearAll} onPress={clearAll} danger />
          </View>
        </View>
      )}
      <ErrorText>{err}</ErrorText>

      {list && list.length === 0 && (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <Ionicons name="notifications-outline" size={32} color={C.gold} />
          </View>
          <Sub style={{ textAlign: 'center' }}>{guru ? t.noNotifs : t.noNotifsAll}</Sub>
        </View>
      )}

      {!!list?.length && (
        <View style={styles.listCard}>
          {list.map((n, i) => {
            const l = look(n, t);
            return (
              <Pressable
                key={n.id}
                disabled={n.read && !target(n)}
                onPress={() => open(n)}
                accessibilityRole="button"
                accessibilityState={{ selected: !n.read }}
                accessibilityLabel={`${l.label}. ${l.body}. ${ago(n.createdAt, t)}`}
                style={({ pressed }) => [styles.row, i > 0 && styles.divider, !n.read && styles.rowNew, pressed && { opacity: 0.7 }]}
              >
                <View style={[styles.icon, { backgroundColor: l.tone + '22' }]}>
                  <Ionicons name={l.icon} size={20} color={l.tone} />
                </View>
                <View style={styles.text}>
                  <View style={styles.top}>
                    <Text style={[styles.label, { color: l.tone }]}>{l.label}</Text>
                    <Text style={styles.when}>{ago(n.createdAt, t)}</Text>
                  </View>
                  <Text style={[styles.body, !n.read && { fontWeight: '700' }]}>{l.body}</Text>
                </View>
                {!n.read && <View style={styles.dot} />}
              </Pressable>
            );
          })}
        </View>
      )}

      {guru && <Sub style={{ fontSize: 13 }}>{t.notifSettingsNote}</Sub>}
    </Screen>
  );
}

function Action({ icon, label, onPress, danger }: { icon: Icon; label: string; onPress: () => void; danger?: boolean }) {
  const col = danger ? C.err : C.gold;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={6} style={({ pressed }) => [styles.action, { borderColor: danger ? 'rgba(255,154,143,0.35)' : 'rgba(212,173,85,0.4)' }, pressed && { opacity: 0.7 }]}>
      <Ionicons name={icon} size={16} color={col} />
      <Text style={[styles.actionText, { color: col }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SP.sm, flexWrap: 'wrap' },
  actions: { flexDirection: 'row', gap: SP.sm, marginLeft: 'auto' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, paddingHorizontal: SP.md, borderRadius: 999, borderWidth: 1, backgroundColor: C.card },
  actionText: { fontSize: 13, fontWeight: '700' },
  unread: { color: C.gold, fontSize: 13, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' },
  empty: { alignItems: 'center', gap: SP.md, paddingVertical: SP.xl * 1.5, paddingHorizontal: SP.lg, marginTop: SP.md, borderRadius: 20, borderWidth: 1, borderColor: C.line, borderStyle: 'dashed', backgroundColor: C.card },
  emptyIcon: { width: 68, height: 68, borderRadius: 34, backgroundColor: C.soft, borderWidth: 1, borderColor: 'rgba(212,173,85,0.4)', alignItems: 'center', justifyContent: 'center' },
  listCard: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: SP.md, padding: SP.md },
  rowNew: { backgroundColor: 'rgba(240,144,58,0.07)' },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 3 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SP.sm },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  when: { color: C.muted, fontSize: 12 },
  body: { color: C.ink, fontSize: 15, lineHeight: 21 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.saffron, marginTop: 6 },
});
