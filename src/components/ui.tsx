import React from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Animated, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, SP } from '../lib/theme';
import { Footer } from './Footer';

/**
 * A scrolling page. Give scrollY to follow the scroll position (for a header that reacts to it), and top for
 * extra space above the content, such as under a fixed bar, and scrollRef to scroll it from code.
 */
export function Screen({ children, onRefresh, refreshing, pad = true, transparent, footer = true, scrollY, top = 0, scrollRef }: { children: React.ReactNode; onRefresh?: () => void; refreshing?: boolean; pad?: boolean; transparent?: boolean; footer?: boolean; scrollY?: Animated.Value; top?: number; scrollRef?: React.Ref<React.ComponentRef<typeof ScrollView>> }) {
  const insets = useSafeAreaInsets();
  return (
    <Animated.ScrollView
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: transparent ? 'transparent' : C.bg }}
      contentContainerStyle={{ paddingTop: insets.top + SP.lg + top, paddingBottom: SP.xl * 2, paddingHorizontal: pad ? SP.lg : 0, gap: SP.md }}
      keyboardShouldPersistTaps="handled"
      scrollEventThrottle={16}
      onScroll={scrollY ? Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }) : undefined}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={C.saffron} progressViewOffset={top} /> : undefined}
    >
      {children}
      {footer && <Footer />}
    </Animated.ScrollView>
  );
}

export const H1 = ({ children, style }: { children: React.ReactNode; style?: object }) => (
  <Text accessibilityRole="header" style={[s.h1, style]}>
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


/** Back to the screen before. */
export function BackBtn({ label }: { label: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={8} style={s.back}>
      <Text style={s.backText}>← {label}</Text>
    </Pressable>
  );
}

/** A labelled on/off switch with an optional second line. */
export function SwitchRow({ label, sub, value, onChange, disabled }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View style={s.switchRow}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.ink}>{label}</Text>
        {!!sub && <Text style={[s.sub, { fontSize: 13, lineHeight: 18 }]}>{sub}</Text>}
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: C.saffron, false: C.line }} thumbColor="#fff" ios_backgroundColor={C.line} />
    </View>
  );
}

/** A label and its value on one line. */
export function KV({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <View style={s.kv}>
      <Text style={[s.sub, { flex: 1 }]}>{k}</Text>
      {typeof v === 'string' || typeof v === 'number' ? <Text style={[s.ink, { fontWeight: '600', textAlign: 'right', flexShrink: 1 }]}>{v}</Text> : v}
    </View>
  );
}

/** Two or more choices shown as pills; one is picked. */
export function Segments<T extends string | number>({ options, value, onChange, label }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SP.sm }}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable key={String(o.id)} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => onChange(o.id)} style={[s.seg, on && s.segOn]}>
            <Text style={[s.segText, on && { color: '#000' }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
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
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingRight: SP.md },
  backText: { color: C.saffron, fontSize: 17, fontWeight: '600' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: SP.md, minHeight: 52 },
  kv: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SP.md, minHeight: 36 },
  seg: { minHeight: 44, paddingHorizontal: SP.lg, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, justifyContent: 'center' },
  segOn: { backgroundColor: C.ink, borderColor: C.ink },
  segText: { color: C.ink, fontSize: 15, fontWeight: '600' },
  box: { width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: C.muted, alignItems: 'center', justifyContent: 'center' },
});

import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform } from 'react-native';
import { fromDay, toDay } from '../lib/dates';
import { fmtDay } from '../lib/profile';
import { useT } from '../i18n';

/** Pick a day. Stored as YYYY-MM-DD. */
export function DateField({ label, value, onChange, min, max, optional }: { label: string; value: string; onChange: (v: string) => void; min?: string; max?: string; optional?: boolean }) {
  const { t } = useT();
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
            locale={t.locale}
            minimumDate={min ? fromDay(min) : undefined}
            maximumDate={max ? fromDay(max) : undefined}
            onChange={(_e, d) => d && onChange(toDay(d))}
          />
        </View>
      ) : (
        <Pressable accessibilityRole="button" onPress={open} style={s.input}>
          <Text style={[s.ink, { lineHeight: 46 }]}>{value ? fmtDay(value, t) : t.chooseDate}</Text>
        </Pressable>
      )}
      {optional && !!value && <Btn title={t.clearDate} kind="ghost" onPress={() => onChange('')} />}
    </View>
  );
}

/** Pick a time of day. Stored as HH:MM. */
export function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const asDate = () => {
    const d = new Date();
    const [h, m] = (value || '18:00').split(':').map(Number);
    d.setHours(h, m, 0, 0);
    return d;
  };
  const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return (
    <View style={{ gap: 6 }}>
      <Label>{label}</Label>
      {Platform.OS === 'ios' ? (
        <View style={{ alignItems: 'flex-start' }}>
          <DateTimePicker value={asDate()} mode="time" themeVariant="dark" onChange={(_e, d) => d && onChange(hhmm(d))} />
        </View>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => DateTimePickerAndroid.open({ value: asDate(), mode: 'time', onChange: (_e, d) => d && onChange(hhmm(d)) })} style={s.input}>
          <Text style={[s.ink, { lineHeight: 46 }]}>{value || '--:--'}</Text>
        </Pressable>
      )}
    </View>
  );
}
