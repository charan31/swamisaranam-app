import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useT } from '../i18n';
import type { Event } from '../lib/dates';
import { mealName, placesLeft } from '../lib/event-meta';
import { C, SP } from '../lib/theme';

type Icon = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
const openUrl = (url: string) => Linking.openURL(url).catch(() => {});

/** One small fact: an icon and a few words, on a soft pill. */
function Fact({ icon, text, tone, label }: { icon: Icon; text: string; tone?: 'ok' | 'bad'; label?: string }) {
  const col = tone === 'ok' ? C.ok : tone === 'bad' ? C.err : C.saffron;
  return (
    <View style={[styles.fact, tone === 'ok' && styles.factOk, tone === 'bad' && styles.factBad]} accessible accessibilityLabel={label ?? text}>
      <MaterialCommunityIcons name={icon} size={15} color={col} />
      <Text style={[styles.factText, tone && { color: col }]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

/**
 * The event's details as short chips instead of labelled lines: who is coming against the limit and the food. Any extra note follows in two lines, then who posted it.
 */
export function EventFacts({ event: e, postedBy }: { event: Event; postedBy?: string | null }) {
  const { t } = useT();
  const left = placesLeft(e);
  const coming =
    e.capacity == null
      ? { text: t.evOpen, label: t.evOpen }
      : { text: `${e.interested}/${e.capacity} · ${left === 0 ? t.evFull : t.evSpotsLeft(left ?? 0)}`, label: t.evComing(e.interested, e.capacity) };
  return (
    <View style={{ gap: SP.sm }}>
      <View style={styles.facts}>
        <Fact icon="account-group" text={coming.text} label={coming.label} tone={left == null ? undefined : left === 0 ? 'bad' : 'ok'} />
        {e.meals.length > 0 && <Fact icon="silverware-fork-knife" text={e.meals.map((m) => mealName(m, t)).join(' · ')} label={`${t.evFood}: ${e.meals.map((m) => mealName(m, t)).join(', ')}`} />}
      </View>
      {!!e.details && (
        <Text style={styles.details} numberOfLines={2}>
          {e.details}
        </Text>
      )}
      {!!postedBy && <Text style={styles.by}>{t.fromGuru(postedBy)}</Text>}
    </View>
  );
}

/** Round icon buttons to call the host and open the place in Maps, when the event has them. */
export function EventLinks({ event: e }: { event: Event }) {
  const { t } = useT();
  return (
    <>
      {!!e.hostPhone && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.evCall(e.hostName || e.hostPhone)}
          onPress={() => openUrl(`tel:${e.hostPhone.replace(/[^0-9+]/g, '')}`)}
          hitSlop={4}
          style={({ pressed }) => [styles.btn, styles.btnCall, pressed && { opacity: 0.7 }]}
        >
          <MaterialCommunityIcons name="phone" size={20} color={C.ok} />
        </Pressable>
      )}
      {!!e.mapsUrl && (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t.evOpenMaps}
          onPress={() => openUrl(e.mapsUrl)}
          hitSlop={4}
          style={({ pressed }) => [styles.btn, pressed && { opacity: 0.7 }]}
        >
          <MaterialCommunityIcons name="map-marker-radius-outline" size={21} color={C.gold} />
        </Pressable>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: SP.sm },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: C.soft },
  factOk: { backgroundColor: 'rgba(111,192,138,0.12)' },
  factBad: { backgroundColor: 'rgba(224,92,92,0.15)' },
  factText: { color: C.ink, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  details: { color: C.muted, fontSize: 14, lineHeight: 20 },
  by: { color: C.muted, opacity: 0.6, fontSize: 12, lineHeight: 17 },
  btn: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  btnCall: { borderColor: 'rgba(111,192,138,0.45)' },
});
