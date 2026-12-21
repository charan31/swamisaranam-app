import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ApiError, api } from '../lib/api';
import { useT } from '../i18n';
import { BackBtn, Btn, Card, ErrorText, H1, Screen, Sub } from '../components/ui';
import { C, SP } from '../lib/theme';

/**
 * The Guruswami sets the Niyamalu every linked Swami follows. Saved practices are added to each linked Swami's
 * Deeksha (a new one, and one already running) and show as fixed on the Swami's Start Deeksha screen.
 */
export default function GuruNiyamalu() {
  const { t } = useT();
  const [saved, setSaved] = useState<string[] | null>(null);
  const [items, setItems] = useState<string[]>([]);
  const [add, setAdd] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);

  useFocusEffect(
    useCallback(() => {
      api<{ items: string[] }>('GET', '/guru/niyamalu')
        .then((r) => {
          setSaved(r.items);
          setItems(r.items);
        })
        .catch((e) => setErr(e instanceof ApiError ? e.message : t.couldNotLoad));
    }, [t.couldNotLoad]),
  );

  const clean = items.map((x) => x.trim()).filter(Boolean);
  const changed = JSON.stringify(clean) !== JSON.stringify(saved ?? []);
  const edit = (f: (l: string[]) => string[]) => {
    setItems(f);
    setDone(false);
  };
  const addItem = () => {
    const s = add.trim();
    if (!s || items.length >= 20) return;
    edit((l) => [...l, s]);
    setAdd('');
  };
  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      const r = await api<{ items: string[] }>('PUT', '/guru/niyamalu', { items: clean });
      setSaved(r.items);
      setItems(r.items);
      setDone(true);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <BackBtn label={t.toolkit} />
      <H1>{t.guruNiyamalu}</H1>
      <Sub>{t.guruNiyamaluSub}</Sub>
      <Card style={{ borderColor: 'rgba(212,173,85,0.5)' }}>
        {saved && items.length === 0 && <Sub>{t.guruNiyamaluEmpty}</Sub>}
        {items.map((x, i) => (
          <View key={i} style={styles.row}>
            <View style={styles.num}>
              <Text style={styles.numText}>{i + 1}</Text>
            </View>
            <TextInput
              accessibilityLabel={t.itemN(i + 1)}
              value={x}
              maxLength={80}
              onChangeText={(v) => edit((l) => l.map((y, j) => (j === i ? v : y)))}
              placeholderTextColor={C.muted}
              style={[styles.input, { flex: 1 }]}
            />
            <Pressable accessibilityRole="button" accessibilityLabel={t.removeItemN(i + 1)} hitSlop={6} onPress={() => edit((l) => l.filter((_, j) => j !== i))} style={styles.x}>
              <Ionicons name="close" size={22} color={C.muted} />
            </Pressable>
          </View>
        ))}
        {items.length < 20 && (
          <View style={styles.row}>
            <TextInput
              accessibilityLabel={t.addPractice}
              placeholder={t.addPractice}
              value={add}
              maxLength={80}
              onChangeText={setAdd}
              onSubmitEditing={addItem}
              returnKeyType="done"
              placeholderTextColor={C.muted}
              style={[styles.input, { flex: 1 }]}
            />
            <Pressable accessibilityRole="button" accessibilityLabel={t.add} hitSlop={6} onPress={addItem} style={styles.x}>
              <Ionicons name="add-circle" size={30} color={C.saffron} />
            </Pressable>
          </View>
        )}
      </Card>
      <ErrorText>{err}</ErrorText>
      {done && !changed && (
        <View style={styles.ok}>
          <Ionicons name="checkmark-circle" size={18} color={C.ok} />
          <Text style={styles.okText}>{t.savedForSwamis}</Text>
        </View>
      )}
      <Btn title={t.saveForSwamis} loading={busy} disabled={!saved || !changed} onPress={save} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SP.sm },
  num: { width: 26, height: 26, borderRadius: 13, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  numText: { color: C.gold, fontSize: 13, fontWeight: '800' },
  input: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.bg, color: C.ink, paddingHorizontal: 12, fontSize: 16 },
  x: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  ok: { flexDirection: 'row', alignItems: 'center', gap: SP.sm },
  okText: { color: C.ok, fontSize: 15, fontWeight: '600', flex: 1 },
});
