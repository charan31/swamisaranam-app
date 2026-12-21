import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { POOJA_LANGS, type PoojaLang } from '../lib/pooja-lang';
import { C, SP } from '../lib/theme';
import { useT } from '../i18n';

/** A sheet that slides up from the bottom with every language; used on Profile and on the Pooja tab. */
export function LangSheet({ visible, value, title, note, onPick, onClose }: { visible: boolean; value: PoojaLang; title: string; note?: string; onPick: (l: PoojaLang) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { t } = useT();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.wrap}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t.close} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + SP.md }]}>
          <View style={styles.grab} />
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {!!note && <Text style={styles.note}>{note}</Text>}
          <View accessibilityRole="radiogroup" accessibilityLabel={title}>
            {POOJA_LANGS.map((l) => {
              const on = l.id === value;
              return (
                <Pressable
                  key={l.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${l.label}, ${l.name}`}
                  onPress={() => onPick(l.id)}
                  style={({ pressed }) => [styles.row, on && styles.rowOn, pressed && { opacity: 0.7 }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.label, on && { color: C.gold }]}>{l.label}</Text>
                    {l.label !== l.name && <Text style={styles.name}>{l.name}</Text>}
                  </View>
                  {on && <Ionicons name="checkmark-circle" size={24} color={C.gold} />}
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: SP.lg, paddingTop: SP.sm, gap: SP.sm, borderWidth: 1, borderColor: C.line },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: C.line, marginBottom: SP.sm },
  title: { color: C.ink, fontSize: 20, fontWeight: '700' },
  note: { color: C.muted, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: SP.md, borderRadius: 14, marginTop: SP.xs },
  rowOn: { backgroundColor: C.soft },
  label: { color: C.ink, fontSize: 18, fontWeight: '600' },
  name: { color: C.muted, fontSize: 13, marginTop: 2 },
});
