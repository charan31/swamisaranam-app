import { useCallback, useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ApiError, api } from '../lib/api';
import { useT } from '../i18n';
import { type IrumudiList } from '../lib/guru';
import { fmtDay } from '../lib/profile';
import { BackBtn, Btn, Card, Chip, ErrorText, Field, H1, Screen, Sub } from '../components/ui';
import { C, SP } from '../lib/theme';

/** The Guruswami edits the Irumudi checklist and shares it with their Swamis. */
export default function GuruIrumudi() {
  const { t, te } = useT();
  const [list, setList] = useState<IrumudiList | null>(null);
  const [items, setItems] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [add, setAdd] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const show = useCallback(
    (l: IrumudiList) => {
      setList(l);
      setItems(l.shared ? l.items.map((i) => i.text) : t.irumudiSample.slice());
      setNote(l.shared ? l.note ?? '' : '');
    },
    [te],
  );
  useFocusEffect(
    useCallback(() => {
      api<IrumudiList>('GET', '/guru/irumudi')
        .then(show)
        .catch((e) => setErr(e instanceof ApiError ? e.message : t.couldNotLoad));
    }, [show, t.couldNotLoad]),
  );

  const clean = items.map((x) => x.trim()).filter(Boolean);
  const addItem = () => {
    const s = add.trim();
    if (!s) return;
    setItems((l) => [...l, s]);
    setAdd('');
  };
  const share = async () => {
    setBusy(true);
    setErr('');
    try {
      show(await api<IrumudiList>('PUT', '/guru/irumudi', { note: note.trim(), items: clean }));
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    } finally {
      setBusy(false);
    }
  };
  const stop = () =>
    Alert.alert(t.stopSharingQ, t.stopSharingBody, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.stopSharing,
        style: 'destructive',
        onPress: async () => {
          try {
            await api('DELETE', '/guru/irumudi');
            show({ shared: false, items: [] });
          } catch (e) {
            setErr(e instanceof ApiError ? e.message : t.couldNotSave);
          }
        },
      },
    ]);
  const asText = () =>
    Share.share({ message: [`${t.irumudiChecklist}:`, ...(note.trim() ? [note.trim()] : []), ...clean.map((x) => `- ${x}`), '', t.footer].join('\n') }).catch(() => {});

  return (
    <Screen>
      <BackBtn label={t.toolkit} />
      <H1>{t.irumudiChecklist}</H1>
      <Sub>{t.irumudiEditSub}</Sub>
      {list?.shared && (
        <Card>
          <Chip text={t.active} tone="ok" />
          <Sub style={{ fontSize: 14 }}>{t.sharedOnDate(fmtDay(String(list.updatedAt).slice(0, 10), t))}</Sub>
        </Card>
      )}
      <Card>
        {items.length === 0 && <Sub>{t.noItems}</Sub>}
        {items.map((x, i) => (
          <View key={i} style={styles.row}>
            <TextInput
              accessibilityLabel={t.itemN(i + 1)}
              value={x}
              maxLength={120}
              onChangeText={(v) => setItems((l) => l.map((y, j) => (j === i ? v : y)))}
              placeholderTextColor={C.muted}
              style={[styles.input, { flex: 1 }]}
            />
            <Pressable accessibilityRole="button" accessibilityLabel={t.removeItemN(i + 1)} hitSlop={6} onPress={() => setItems((l) => l.filter((_, j) => j !== i))} style={styles.x}>
              <Ionicons name="close" size={22} color={C.muted} />
            </Pressable>
          </View>
        ))}
        <View style={styles.row}>
          <TextInput accessibilityLabel={t.addItem} placeholder={t.addItem} value={add} maxLength={120} onChangeText={setAdd} onSubmitEditing={addItem} returnKeyType="done" placeholderTextColor={C.muted} style={[styles.input, { flex: 1 }]} />
          <Pressable accessibilityRole="button" accessibilityLabel={t.add} hitSlop={6} onPress={addItem} style={styles.x}>
            <Ionicons name="add" size={24} color={C.saffron} />
          </Pressable>
        </View>
        <Field label={t.noteForSwamis} value={note} onChangeText={setNote} maxLength={300} multiline style={{ minHeight: 72, paddingTop: 12, textAlignVertical: 'top' }} />
        {!list?.shared && <Sub style={{ fontSize: 13 }}>{t.sampleNote}</Sub>}
      </Card>
      <ErrorText>{err}</ErrorText>
      <Btn title={list?.shared ? t.updateShared : t.shareWithSwamis} loading={busy} disabled={!clean.length} onPress={share} />
      <Btn title={t.shareAsText} kind="ghost" disabled={!clean.length} onPress={asText} />
      {list?.shared && <Btn title={t.stopSharing} kind="danger" onPress={stop} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SP.sm },
  input: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.bg, color: C.ink, paddingHorizontal: 12, fontSize: 16 },
  x: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
