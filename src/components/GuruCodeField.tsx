import { StyleSheet, Text, TextInput, View } from 'react-native';
import { C } from '../lib/theme';
import { Label } from './ui';

/**
 * The box for a Guruswami's code. Every code is "AYY-" and four digits, so "AYY-" is printed and the Swami types
 * only the number, on the number pad. value and onChange use the whole code ("AYY-4821"), or '' when empty.
 */
export function GuruCodeField({ label, value, onChange, onSubmit }: { label: string; value: string; onChange: (code: string) => void; onSubmit?: () => void }) {
  const digits = value.replace(/^AYY-?/i, '').replace(/\D/g, '').slice(0, 4);
  return (
    <View style={{ gap: 6 }}>
      <Label>{label}</Label>
      <View style={styles.box}>
        <Text style={styles.prefix}>AYY-</Text>
        <TextInput
          value={digits}
          onChangeText={(v) => {
            const d = v.replace(/\D/g, '').slice(0, 4);
            onChange(d ? `AYY-${d}` : '');
          }}
          keyboardType="number-pad"
          maxLength={4}
          placeholder="1234"
          placeholderTextColor={C.muted}
          onSubmitEditing={onSubmit}
          returnKeyType="search"
          accessibilityLabel={`${label}, AYY dash, four digits`}
          style={styles.input}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.bg, paddingHorizontal: 14 },
  prefix: { color: C.gold, fontSize: 20, fontWeight: '700', letterSpacing: 2 },
  input: { flex: 1, color: C.ink, fontSize: 20, fontWeight: '700', letterSpacing: 6, paddingVertical: 10, paddingLeft: 4 },
});
