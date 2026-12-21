import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useT } from '../i18n';
import { POOJA_LANGS, type PoojaLang } from '../lib/pooja-lang';
import { FS_MAX, FS_MIN } from '../lib/reading-prefs';
import { LangSheet } from './LangSheet';
import { C, SP } from '../lib/theme';

/**
 * Reading controls that float at the bottom right of a reading screen: the language (the full list opens from the
 * bottom), smaller and larger text.
 */
export function ReadingTools({ lang, fs, bottom = SP.lg, onPickLang, onSize }: {
  lang: PoojaLang;
  fs: number;
  bottom?: number;
  onPickLang: (id: PoojaLang) => void;
  onSize: (delta: number) => void;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const info = POOJA_LANGS.find((l) => l.id === lang)!;
  return (
    <>
      <LangSheet
        visible={open}
        value={lang}
        title={t.poojaLang}
        note={`${t.poojaLangNote} ${t.scriptNote}`}
        onPick={(id) => {
          setOpen(false);
          onPickLang(id);
        }}
        onClose={() => setOpen(false)}
      />
      <View style={[styles.bar, { bottom }]} accessibilityRole="toolbar" accessibilityLabel={t.readingTools}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${t.poojaLang}: ${info.label}. ${t.changeLang}`} onPress={() => setOpen(true)} style={styles.lang}>
          <Ionicons name="language" size={18} color={C.gold} />
          <Text style={styles.langText}>{info.short}</Text>
        </Pressable>
        <View style={styles.sep} />
        <Pressable accessibilityRole="button" accessibilityLabel={t.smallerText} accessibilityState={{ disabled: fs <= FS_MIN }} disabled={fs <= FS_MIN} onPress={() => onSize(-2)} style={styles.btn}>
          <Text style={[styles.glyph, { fontSize: 16 }, fs <= FS_MIN && styles.off]}>a</Text>
        </Pressable>
        <View style={styles.sep} />
        <Pressable accessibilityRole="button" accessibilityLabel={t.largerText} accessibilityState={{ disabled: fs >= FS_MAX }} disabled={fs >= FS_MAX} onPress={() => onSize(2)} style={styles.btn}>
          <Text style={[styles.glyph, { fontSize: 25 }, fs >= FS_MAX && styles.off]}>A</Text>
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    right: SP.lg,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.gold,
    borderRadius: 999,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  lang: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 48, paddingLeft: SP.md, paddingRight: SP.sm + 2, justifyContent: 'center' },
  langText: { color: C.gold, fontSize: 15, fontWeight: '700' },
  btn: { width: 52, height: 48, alignItems: 'center', justifyContent: 'center' },
  sep: { width: 1, height: 28, backgroundColor: C.line },
  glyph: { color: C.gold, fontWeight: '700' },
  off: { color: C.muted, opacity: 0.5 },
});
