import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { api } from '../lib/api';
import { C, SP } from '../lib/theme';
import { Label } from './ui';

type Suggestion = { id: string; name: string; detail: string };
type CityPlace = { id: string; name: string; state: string };

// Groups one search (the typing and the pick) for Google's billing. A new one starts after each pick.
const newSession = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

/**
 * A city box with suggestions from Google Maps (through the server) as the person types. Picking one gives its
 * place id, used to show events and Guruswamis nearby. A city typed without picking is kept as plain text.
 */
export function CityField({ label, value, placeId, onChange, placeholder }: {
  label: string;
  value: string;
  placeId: string | null;
  onChange: (city: string, placeId: string | null) => void;
  placeholder?: string;
}) {
  const [list, setList] = useState<Suggestion[]>([]);
  const [busy, setBusy] = useState(false);
  const session = useRef(newSession());
  // The text a pick set, so the box does not search for it again.
  const picked = useRef(placeId ? value : '');

  useEffect(() => {
    const q = value.trim();
    if (q.length < 2 || q === picked.current) {
      setList([]);
      return;
    }
    let live = true;
    const h = setTimeout(() => {
      api<Suggestion[]>('GET', `/places/cities?q=${encodeURIComponent(q)}&session=${session.current}`)
        .then((r) => live && setList(r))
        .catch(() => live && setList([]));
    }, 250);
    return () => {
      live = false;
      clearTimeout(h);
    };
  }, [value]);

  const pick = async (s: Suggestion) => {
    setList([]);
    setBusy(true);
    try {
      const p = await api<CityPlace>('POST', '/places/cities/resolve', { id: s.id, session: session.current });
      picked.current = p.name;
      onChange(p.name, p.id);
    } catch {
      // Keep what was picked as text, so the person is not stuck.
      picked.current = s.name;
      onChange(s.name, null);
    } finally {
      session.current = newSession();
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 6 }}>
      <Label>{label}</Label>
      <View style={[styles.box, !!placeId && { borderColor: C.gold }]}>
        <Ionicons name="location-outline" size={20} color={placeId ? C.gold : C.muted} />
        <TextInput
          value={value}
          onChangeText={(v) => onChange(v, null)}
          placeholder={placeholder}
          placeholderTextColor={C.muted}
          accessibilityLabel={label}
          autoCorrect={false}
          maxLength={80}
          style={styles.input}
        />
        {busy ? <ActivityIndicator color={C.gold} /> : placeId ? <Ionicons name="checkmark-circle" size={20} color={C.gold} /> : null}
      </View>
      {list.length > 0 && (
        <View style={styles.list} accessibilityRole="list">
          {list.map((s, i) => (
            <Pressable
              key={s.id}
              accessibilityRole="button"
              accessibilityLabel={[s.name, s.detail].filter(Boolean).join(', ')}
              onPress={() => pick(s)}
              style={({ pressed }) => [styles.row, i > 0 && styles.rowLine, pressed && { backgroundColor: C.soft }]}
            >
              <Text style={styles.name}>{s.name}</Text>
              {!!s.detail && <Text style={styles.detail}>{s.detail}</Text>}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: SP.sm, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.bg, paddingHorizontal: 12 },
  input: { flex: 1, color: C.ink, fontSize: 16, minHeight: 48 },
  list: { borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.bg, overflow: 'hidden' },
  row: { minHeight: 48, justifyContent: 'center', paddingHorizontal: SP.md, paddingVertical: SP.sm },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  name: { color: C.ink, fontSize: 16, fontWeight: '600' },
  detail: { color: C.muted, fontSize: 13, marginTop: 2 },
});
