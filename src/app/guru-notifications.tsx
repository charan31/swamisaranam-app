import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ApiError, api } from '../lib/api';
import { useT } from '../i18n';
import { ago, type Notif } from '../lib/guru';
import { BackBtn, Card, Chip, ErrorText, H1, Screen, Sub } from '../components/ui';
import { C, SP } from '../lib/theme';

/** Updates from the Swamis who share with this Guruswami. Opening the list marks them read. */
export default function GuruNotifications() {
  const { t } = useT();
  const [list, setList] = useState<Notif[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setBusy(true);
    try {
      setList(await api<Notif[]>('GET', '/guru/notifications?limit=100'));
      setErr('');
      api('POST', '/guru/notifications/read').catch(() => {});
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

  const kind = (k: Notif['type']) => (k === 'POOJA_DONE' ? t.kPooja : k === 'NIYAMAM_DONE' ? t.kNia : k === 'DEEKSHA_STARTED' ? t.kDeek : t.kReq);

  return (
    <Screen onRefresh={load} refreshing={busy}>
      <BackBtn label={t.toolkit} />
      <H1>{t.notifications}</H1>
      <Sub>{t.notifSub}</Sub>
      <ErrorText>{err}</ErrorText>
      {list.length === 0 && !busy && (
        <Card>
          <Sub>{t.noNotifs}</Sub>
        </Card>
      )}
      {list.map((n) => (
        <Card key={n.id}>
          <View style={styles.row}>
            <Chip text={kind(n.type)} tone={n.type === 'JOIN_REQUEST' ? 'gold' : 'muted'} />
            <Sub style={{ fontSize: 13 }}>{ago(n.createdAt, t)}</Sub>
          </View>
          <Text style={[styles.body, !n.read && { fontWeight: '700' }]}>{n.text}</Text>
        </Card>
      ))}
      <Sub style={{ fontSize: 13 }}>{t.notifSettingsNote}</Sub>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SP.sm },
  body: { color: C.ink, fontSize: 16, lineHeight: 23 },
});
