import React from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, SP } from '../lib/theme';

export function Screen({ children, onRefresh, refreshing, pad = true }: { children: React.ReactNode; onRefresh?: () => void; refreshing?: boolean; pad?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ paddingTop: insets.top + SP.lg, paddingBottom: SP.xl * 2, paddingHorizontal: pad ? SP.lg : 0, gap: SP.md }}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={C.saffron} /> : undefined}
    >
      {children}
    </ScrollView>
  );
}

export const H1 = ({ children }: { children: React.ReactNode }) => (
  <Text accessibilityRole="header" style={s.h1}>
    {children}
  </Text>
);
export const Sub = ({ children, style }: { children: React.ReactNode; style?: object }) => <Text style={[s.sub, style]}>{children}</Text>;
export const Label = ({ children }: { children: React.ReactNode }) => <Text style={s.label}>{children}</Text>;
export const ErrorText = ({ children }: { children?: React.ReactNode }) => (children ? <Text accessibilityRole="alert" style={s.err}>{children}</Text> : null);

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Btn({ title, onPress, kind = 'primary', loading, disabled }: { title: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; loading?: boolean; disabled?: boolean }) {
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [s.btn, kind === 'primary' && s.btnPrimary, kind === 'ghost' && s.btnGhost, kind === 'danger' && s.btnDanger, off && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}
    >
      {loading ? <ActivityIndicator color={kind === 'primary' ? '#000' : C.saffron} /> : <Text style={[s.btnText, kind === 'primary' ? { color: '#000' } : kind === 'danger' ? { color: C.err } : { color: C.saffron }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, ...p }: { label: string } & TextInputProps) {
  return (
    <View style={{ gap: 6 }}>
      <Label>{label}</Label>
      <TextInput placeholderTextColor={C.muted} {...p} style={[s.input, p.style]} accessibilityLabel={label} />
    </View>
  );
}

export function Chip({ text, tone = 'muted' }: { text: string; tone?: 'ok' | 'bad' | 'muted' | 'gold' }) {
  const col = tone === 'ok' ? C.ok : tone === 'bad' ? C.err : tone === 'gold' ? C.gold : C.muted;
  return (
    <View style={[s.chip, { borderColor: col }]}>
      <Text style={{ color: col, fontSize: 13, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}

export function Check({ label, checked, onToggle, disabled }: { label: string; checked: boolean; onToggle: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked, disabled }} onPress={disabled ? undefined : onToggle} style={s.checkRow}>
      <View style={[s.box, checked && { backgroundColor: C.saffron, borderColor: C.saffron }]}>{checked && <Text style={{ color: '#000', fontWeight: '800' }}>✓</Text>}</View>
      <Text style={[s.ink, { flex: 1 }, checked && { color: C.muted }]}>{label}</Text>
    </Pressable>
  );
}

export function Centered({ children }: { children: React.ReactNode }) {
  return <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: SP.xl, gap: SP.md }}>{children}</View>;
}

const s = StyleSheet.create({
  h1: { color: C.ink, fontSize: 28, fontWeight: '700' },
  sub: { color: C.muted, fontSize: 15, lineHeight: 22 },
  label: { color: C.muted, fontSize: 13, fontWeight: '600', letterSpacing: 0.3 },
  err: { color: C.err, fontSize: 14 },
  ink: { color: C.ink, fontSize: 16, lineHeight: 24 },
  card: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 16, padding: SP.lg, gap: SP.sm },
  btn: { minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SP.lg },
  btnPrimary: { backgroundColor: C.saffron },
  btnGhost: { borderWidth: 1, borderColor: C.line, backgroundColor: 'transparent' },
  btnDanger: { borderWidth: 1, borderColor: C.err, backgroundColor: 'transparent' },
  btnText: { fontSize: 16, fontWeight: '700' },
  input: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.bg, color: C.ink, paddingHorizontal: 12, fontSize: 16 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  box: { width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: C.muted, alignItems: 'center', justifyContent: 'center' },
});
export const textStyles = s;

import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform } from 'react-native';
import { fromDay, prettyDay, toDay } from '../lib/dates';

/** Pick a day. Stored as YYYY-MM-DD. */
export function DateField({ label, value, onChange, min, max, optional }: { label: string; value: string; onChange: (v: string) => void; min?: string; max?: string; optional?: boolean }) {
  const open = () => {
    const cur = value ? fromDay(value) : new Date();
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: cur,
        mode: 'date',
        minimumDate: min ? fromDay(min) : undefined,
        maximumDate: max ? fromDay(max) : undefined,
        onChange: (_e, d) => d && onChange(toDay(d)),
      });
    }
  };
  return (
    <View style={{ gap: 6 }}>
      <Label>{label}</Label>
      {Platform.OS === 'ios' ? (
        <View style={{ alignItems: 'flex-start' }}>
          <DateTimePicker
            value={value ? fromDay(value) : new Date()}
            mode="date"
            themeVariant="dark"
            minimumDate={min ? fromDay(min) : undefined}
            maximumDate={max ? fromDay(max) : undefined}
            onChange={(_e, d) => d && onChange(toDay(d))}
          />
        </View>
      ) : (
        <Pressable accessibilityRole="button" onPress={open} style={s.input}>
          <Text style={[s.ink, { lineHeight: 46 }]}>{value ? prettyDay(value) : 'Choose a date'}</Text>
        </Pressable>
      )}
      {optional && !!value && <Btn title="Clear date" kind="ghost" onPress={() => onChange('')} />}
    </View>
  );
}
