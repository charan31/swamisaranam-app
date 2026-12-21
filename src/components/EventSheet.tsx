import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ApiError, api } from '../lib/api';
import { useT } from '../i18n';
import { todayLocal, type Event, type EventCategory, type EventMeal } from '../lib/dates';
import { EVENT_CATEGORIES, EVENT_MEALS, mealName } from '../lib/event-meta';
import { C, SP } from '../lib/theme';
import { CityField } from './CityField';
import { Btn, DateField, ErrorText, Field, Label, Segments, Sub, TimeField } from './ui';

/** A stored start time as the India date and time the form shows. */
const istParts = (iso: string) => {
  const s = new Date(Date.parse(iso) + 330 * 60_000).toISOString();
  return { date: s.slice(0, 10), time: s.slice(11, 16) };
};

type Cap = 'open' | 5 | 10 | 15 | 'other';
const QUICK = [5, 10, 15];

/**
 * The form to add an event or change one, in a sheet that slides up from the bottom. `event` is the one being
 * changed, or null to add a new one. The sheet is built fresh each time it opens, so it always starts from `event`.
 */
export function EventSheet({ visible, event, base, cityHint, onClose, onSaved }: {
  visible: boolean;
  event: Event | null;
  base: string;
  cityHint?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {visible && <Form event={event} base={base} cityHint={cityHint} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function Form({ event, base, cityHint, onClose, onSaved }: { event: Event | null; base: string; cityHint?: string; onClose: () => void; onSaved: () => void }) {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  // Older events may have no date or no time: the form starts them at today and 6 PM, to be corrected.
  const p = event?.startsAt ? istParts(event.startsAt) : null;
  const [title, setTitle] = useState(event?.title ?? '');
  const [date, setDate] = useState(p && p.date >= todayLocal() ? p.date : todayLocal());
  const [time, setTime] = useState(p && !event?.allDay ? p.time : '18:00');
  const [venue, setVenue] = useState(event?.venue ?? '');
  const [city, setCity] = useState(event?.place?.name ?? '');
  const [placeId, setPlaceId] = useState<string | null>(event?.place?.id ?? null);
  // A Guru Swamy's event needs a category, and can be open to everyone nearby.
  // A Guru Swamy's and a Swami's events use the full form; an administrator's is simpler.
  const swami = base.startsWith('/community');
  const guru = base.startsWith('/guru') || swami;
  const [category, setCategory] = useState<EventCategory | null>(event?.category ?? null);
  const c0 = event?.capacity ?? null;
  const [cap, setCap] = useState<Cap>(c0 == null ? 'open' : QUICK.includes(c0) ? (c0 as Cap) : 'other');
  const [capText, setCapText] = useState(c0 != null && !QUICK.includes(c0) ? String(c0) : '');
  const [hostName, setHostName] = useState(event?.hostName ?? '');
  const [hostPhone, setHostPhone] = useState(event?.hostPhone ?? '');
  const [mapsUrl, setMapsUrl] = useState(event?.mapsUrl ?? '');
  const [meals, setMeals] = useState<EventMeal[]>(event?.meals ?? []);
  const [details, setDetails] = useState(event?.details ?? '');
  const [openToAll, setOpenToAll] = useState(event?.openToAll ?? false);
  const [err, setErr] = useState('');
  const capacity = cap === 'open' ? null : cap === 'other' ? parseInt(capText, 10) || 0 : cap;
  const ready = title.trim().length >= 2 && !!date && !!time && (!guru || !!category) && (capacity == null || capacity >= 1);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setErr('');
    setBusy(true);
    try {
      // The date and time picked are India time, the same as the server and every other screen.
      const startsAt = `${date}T${time}:00+05:30`;
      // A city typed without picking a suggestion is kept in the venue line, so it is not lost.
      const typed = !placeId && city.trim() ? city.trim() : '';
      const v = [venue.trim(), typed].filter(Boolean).join(', ');
      if (openToAll && !placeId) {
        setErr(t.evAudAllSub);
        setBusy(false);
        return;
      }
      const body = {
        title: title.trim(),
        startsAt,
        allDay: false,
        venue: v || undefined,
        placeId: placeId ?? null,
        category,
        capacity,
        hostName: hostName.trim(),
        hostPhone: hostPhone.trim(),
        mapsUrl: mapsUrl.trim(),
        meals,
        details: details.trim(),
        openToAll: guru && openToAll,
      };
      if (event) await api('PATCH', `${base}/${event.id}`, body);
      else await api('POST', base, body);
      onSaved();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
      setBusy(false);
    }
  };

  const heading = event ? t.editEventTitle : t.newEvent;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.wrap}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t.close} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + SP.md, maxHeight: '92%' }]}>
        <View style={styles.grab} />
        <View style={styles.head}>
          <View style={styles.headIcon}>
            <Ionicons name={event ? 'create-outline' : 'calendar-outline'} size={20} color={C.gold} />
          </View>
          <Text accessibilityRole="header" style={styles.title}>
            {heading}
          </Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t.close} style={styles.x}>
            <Ionicons name="close" size={22} color={C.muted} />
          </Pressable>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          {/* Category */}
          <View style={{ gap: 6 }}>
            <Label>{t.evCategory}</Label>
            <View accessibilityRole="radiogroup" accessibilityLabel={t.evCategory} style={styles.cats}>
              {EVENT_CATEGORIES.map((c, i) => {
                const on = category === c.id;
                return (
                  <Pressable key={c.id} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setCategory(on && !guru ? null : c.id)} style={[styles.cat, on && styles.catOn]}>
                    <MaterialCommunityIcons name={c.icon} size={18} color={on ? '#000' : C.gold} />
                    <Text style={[styles.catText, on && { color: '#000' }]}>{t.evCategories[i]}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <Field label={t.eventTitle} value={title} onChangeText={setTitle} maxLength={80} placeholder="" />
          <View style={styles.when}>
            <View style={{ flex: 1 }}>
              <DateField label={t.eventDate} value={date} onChange={setDate} min={todayLocal()} />
            </View>
            <View style={{ flex: 1 }}>
              <TimeField label={t.eventTime} value={time} onChange={setTime} />
            </View>
          </View>

          {/* How many Swamis can come */}
          <View style={{ gap: 6 }}>
            <Label>{t.evCapacity}</Label>
            <Sub style={styles.hint}>{t.evCapacitySub}</Sub>
            <Segments<Cap>
              label={t.evCapacity}
              value={cap}
              onChange={setCap}
              options={[{ id: 'open', label: t.evOpen }, ...QUICK.map((n) => ({ id: n as Cap, label: String(n) })), { id: 'other', label: t.evOther }]}
            />
            {cap === 'other' && <Field label={t.evCount} value={capText} onChangeText={(x) => setCapText(x.replace(/[^0-9]/g, '').slice(0, 4))} keyboardType="number-pad" placeholder="" />}
          </View>

          {/* Where */}
          <CityField label={t.eventCity} value={city} placeId={placeId} placeholder="" onChange={(c, id) => { setCity(c); setPlaceId(id); }} />
          {!!cityHint && <Sub style={styles.hint}>{cityHint}</Sub>}
          <Field label={t.eventVenue} value={venue} onChangeText={setVenue} maxLength={200} placeholder="" multiline style={styles.multi} />
          <Field label={t.evMaps} value={mapsUrl} onChangeText={setMapsUrl} maxLength={300} placeholder="https://maps.app.goo.gl/…" autoCapitalize="none" autoCorrect={false} keyboardType="url" />

          {/* Host */}
          <View style={styles.group}>
            <View style={styles.groupHead}>
              <MaterialCommunityIcons name="home-heart" size={18} color={C.gold} />
              <Text style={styles.groupTitle}>{t.evHost}</Text>
            </View>
            <Field label={t.evHostName} value={hostName} onChangeText={setHostName} maxLength={80} placeholder="" />
            <Field label={t.evHostPhone} value={hostPhone} onChangeText={setHostPhone} maxLength={20} placeholder="" keyboardType="phone-pad" />
            <Sub style={styles.hint}>{t.evHostNote}</Sub>
          </View>

          {/* Food */}
          <View style={{ gap: 6 }}>
            <Label>{t.evFood}</Label>
            <View style={styles.cats}>
              {EVENT_MEALS.map((m) => {
                const on = meals.includes(m);
                return (
                  <Pressable key={m} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setMeals(on ? meals.filter((x) => x !== m) : [...meals, m])} style={[styles.cat, on && styles.catOn]}>
                    <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={on ? '#000' : C.gold} />
                    <Text style={[styles.catText, on && { color: '#000' }]}>{mealName(m, t)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Field label={t.evDetails} value={details} onChangeText={setDetails} maxLength={500} placeholder="" multiline style={styles.multi} />

          {/* Who sees it: the poster's group (a Guru Swamy's Swamis, or a Swami's Guru Swamy group), or everyone nearby */}
          {guru && (
            <View style={{ gap: 6 }}>
              <Label>{t.evAudience}</Label>
              <Segments<'mine' | 'all'> label={t.evAudience} value={openToAll ? 'all' : 'mine'} onChange={(v) => setOpenToAll(v === 'all')} options={[{ id: 'mine', label: swami ? t.evAudGroup : t.evAudMine }, { id: 'all', label: t.evAudAll }]} />
              <Sub style={styles.hint}>{openToAll ? (swami ? t.evAudAllSubSwami : t.evAudAllSub) : swami ? t.evAudGroupSub : t.evAudMineSub}</Sub>
            </View>
          )}
          <ErrorText>{err}</ErrorText>
          <Btn title={event ? t.saveChanges : t.addEvent} loading={busy} disabled={!ready} onPress={save} />
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: SP.sm, borderWidth: 1, borderColor: C.line, borderBottomWidth: 0 },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: C.line, marginBottom: SP.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: SP.md, paddingHorizontal: SP.lg, paddingBottom: SP.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  headIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, color: C.ink, fontSize: 20, fontWeight: '700' },
  x: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1c1a17' },
  body: { paddingHorizontal: SP.lg, paddingTop: SP.lg, paddingBottom: SP.md, gap: SP.md },
  when: { flexDirection: 'row', gap: SP.md },
  hint: { fontSize: 13, lineHeight: 18, marginTop: -SP.xs },
  cats: { flexDirection: 'row', flexWrap: 'wrap', gap: SP.sm },
  cat: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 42, paddingHorizontal: SP.md, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(212,173,85,0.45)' },
  catOn: { backgroundColor: C.gold, borderColor: C.gold },
  catText: { color: C.ink, fontSize: 15, fontWeight: '600' },
  multi: { minHeight: 76, textAlignVertical: 'top', paddingTop: 12 },
  group: { gap: SP.md, padding: SP.md, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: 'rgba(255,255,255,0.02)' },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: SP.sm },
  groupTitle: { color: C.ink, fontSize: 16, fontWeight: '700' },
});
