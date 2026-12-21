import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useT, type Locale } from "../i18n";
import {
  daysUntil,
  eventWhere,
  eventWhereNear,
  type Event,
} from "../lib/dates";
import {
  categoryIcon,
  categoryName,
  mealName,
  placesLeft,
} from "../lib/event-meta";
import { C, SP } from "../lib/theme";

/** An event's start in India time, split for the date tile: weekday, day, month, time and days from today. */
function whenParts(e: Event, t: Locale) {
  if (!e.startsAt) return null;
  const d = new Date(Date.parse(e.startsAt) + 330 * 60_000); // shift to India time, then read the UTC fields
  const h = d.getUTCHours();
  return {
    weekday: t.weekdays[d.getUTCDay()],
    day: d.getUTCDate(),
    month: t.months[d.getUTCMonth()],
    time: e.allDay
      ? ""
      : t.time(
          h % 12 || 12,
          String(d.getUTCMinutes()).padStart(2, "0"),
          h < 12,
        ),
    inDays: daysUntil(d.toISOString().slice(0, 10)),
  };
}

/**
 * The top of an event card, the same for Swamis and Guru Swamys: a date tile (weekday, day, month), then the
 * category, title, time with how soon it is, and place. `near` adds the distance from the viewer.
 */
export function EventHeader({
  event: e,
  near,
  host,
}: {
  event: Event;
  near?: boolean;
  /** Show the host's name on a line above the place. */
  host?: boolean;
}) {
  const { t } = useT();
  const w = whenParts(e, t);
  return (
    <View style={{ gap: SP.sm }}>
      <View style={styles.top}>
        <View
          style={styles.tile}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {w ? (
            <>
              <Text style={styles.tileWd}>{w.weekday}</Text>
              <Text style={styles.tileDay}>{w.day}</Text>
              <Text style={styles.tileMon}>{w.month}</Text>
            </>
          ) : (
            <Ionicons name="calendar-outline" size={26} color={C.gold} />
          )}
        </View>
        <View style={styles.info}>
          {(!!e.category || (!!w?.time && w.inDays <= 30)) && (
            <View style={styles.chips}>
              <EventCategoryChip event={e} />
              {!!w?.time && w.inDays <= 30 && (
                <View style={styles.soon}>
                  <Text style={styles.soonText}>{t.inDays(w.inDays)}</Text>
                </View>
              )}
            </View>
          )}
          <Text style={styles.title} numberOfLines={2}>
            {e.title}
          </Text>
          <View style={styles.meta}>
            <Ionicons name="time-outline" size={15} color={C.saffron} />
            <Text style={styles.metaText}>
              {w ? w.time || t.inDays(w.inDays) : e.when || t.dateTbc}
            </Text>
          </View>
        </View>
      </View>
      {host && !!(e.hostName || e.hostPhone) && (
        <View
          style={styles.place}
          accessible
          accessibilityLabel={`${t.evHost}: ${e.hostName || e.hostPhone}`}
        >
          <MaterialCommunityIcons
            name="home-heart"
            size={17}
            color={C.saffron}
            style={{ marginTop: 2 }}
          />
          <Text style={[styles.placeText, { flex: 1 }]} numberOfLines={1}>
            <Text style={{ color: C.muted }}>{t.evHost}: </Text>
            {e.hostName || e.hostPhone}
          </Text>
        </View>
      )}
      {/* The place, full width under the date tile, in line with the rows below it. */}
      <View style={styles.place}>
        <MaterialCommunityIcons
          name="map-marker-outline"
          size={17}
          color={C.saffron}
          style={{ marginTop: 2 }}
        />
        <Text style={[styles.placeText, { flex: 1 }]} numberOfLines={3}>
          {near ? eventWhereNear(e, t) : eventWhere(e, t)}
        </Text>
      </View>
    </View>
  );
}

/** The event's category as a small gold pill with its icon. Nothing for an event with no category. */
export function EventCategoryChip({
  event,
}: {
  event: Pick<Event, "category">;
}) {
  const { t } = useT();
  if (!event.category) return null;
  return (
    <View style={styles.cat}>
      <MaterialCommunityIcons
        name={categoryIcon(event.category)}
        size={14}
        color={C.gold}
      />
      <Text style={styles.catText}>{categoryName(event.category, t)}</Text>
    </View>
  );
}

/**
 * The details of an event under its title, time and place: how many Swamis are coming against its limit, and (not
 * `compact`) the host with a call button, the food served, a Google Maps button and other details. `audience` adds
 * who can see it, for the Guru Swamy's own list.
 */
export function EventInfo({
  event: e,
  compact,
  audience,
}: {
  event: Event;
  compact?: boolean;
  audience?: boolean;
}) {
  const { t } = useT();
  const left = placesLeft(e);
  const full = left === 0;
  const pct = e.capacity
    ? Math.min(100, Math.round((e.interested / e.capacity) * 100))
    : 0;
  const open = (url: string) => Linking.openURL(url).catch(() => {});

  return (
    <View style={{ gap: SP.sm }}>
      {/* Coming, against the limit */}
      <View style={{ gap: 6 }}>
        <View style={styles.row}>
          <MaterialCommunityIcons
            name="account-group"
            size={17}
            color={C.saffron}
          />
          <Text style={[styles.text, { flex: 1 }]}>
            {e.capacity == null
              ? `${t.evOpen} · ${t.evComing(e.interested, null)}`
              : t.evComing(e.interested, e.capacity)}
          </Text>
          {left != null && (
            <View style={[styles.badge, full && styles.badgeFull]}>
              <Text style={[styles.badgeText, full && { color: "#000" }]}>
                {full ? t.evFull : t.evSpotsLeft(left)}
              </Text>
            </View>
          )}
        </View>
        {e.capacity != null && (
          <View
            style={styles.bar}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <View
              style={[
                styles.fill,
                { width: `${pct}%` },
                full && { backgroundColor: C.err },
              ]}
            />
          </View>
        )}
      </View>

      {!compact && (
        <>
          {!!(e.hostName || e.hostPhone) && (
            <View style={styles.row}>
              <MaterialCommunityIcons
                name="home-heart"
                size={17}
                color={C.saffron}
              />
              <Text style={[styles.text, { flex: 1 }]}>
                <Text style={styles.label}>{t.evHost}: </Text>
                {e.hostName || e.hostPhone}
              </Text>
              {!!e.hostPhone && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.evCall(e.hostName || e.hostPhone)}
                  onPress={() =>
                    open(`tel:${e.hostPhone.replace(/[^0-9+]/g, "")}`)
                  }
                  hitSlop={6}
                  style={({ pressed }) => [
                    styles.call,
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <MaterialCommunityIcons name="phone" size={17} color="#000" />
                </Pressable>
              )}
            </View>
          )}

          {e.meals.length > 0 && (
            <View style={styles.row}>
              <MaterialCommunityIcons
                name="silverware-fork-knife"
                size={17}
                color={C.saffron}
              />
              <Text style={styles.label}>{t.evFood}:</Text>
              {e.meals.map((m) => (
                <View key={m} style={styles.meal}>
                  <Text style={styles.mealText}>{mealName(m, t)}</Text>
                </View>
              ))}
            </View>
          )}

          {!!e.details && (
            <View style={[styles.row, { alignItems: "flex-start" }]}>
              <MaterialCommunityIcons
                name="information-outline"
                size={17}
                color={C.saffron}
                style={{ marginTop: 2 }}
              />
              <Text style={[styles.text, { flex: 1 }]}>{e.details}</Text>
            </View>
          )}

          {(audience || !!e.mapsUrl) && (
            <View style={styles.row}>
              {audience && e.by !== "ADMIN" && (
                <View style={styles.aud}>
                  <MaterialCommunityIcons
                    name={e.openToAll ? "earth" : "lock"}
                    size={14}
                    color={C.muted}
                  />
                  <Text style={styles.audText}>
                    {e.openToAll ? t.evAudAll : e.by === "SWAMI" ? t.evAudGroup : t.evAudMine}
                  </Text>
                </View>
              )}
              <View style={{ flex: 1 }} />
              {!!e.mapsUrl && (
                <Pressable
                  accessibilityRole="link"
                  onPress={() => open(e.mapsUrl)}
                  style={({ pressed }) => [
                    styles.maps,
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="google-maps"
                    size={17}
                    color={C.gold}
                  />
                  <Text style={styles.mapsText}>{t.evOpenMaps}</Text>
                </Pressable>
              )}
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", gap: SP.md },
  tile: {
    width: 64,
    minHeight: 74,
    borderRadius: 14,
    backgroundColor: C.soft,
    borderWidth: 1,
    borderColor: "rgba(212,173,85,0.45)",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: SP.sm,
    alignSelf: "flex-start",
  },
  tileWd: {
    color: C.saffron,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  tileDay: { color: C.ink, fontSize: 26, fontWeight: "800", lineHeight: 30 },
  tileMon: {
    color: C.gold,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  info: { flex: 1, gap: 6, justifyContent: "center" },
  title: { color: C.ink, fontSize: 18, fontWeight: "700", lineHeight: 24 },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  metaText: { color: C.muted, fontSize: 14, lineHeight: 19 },
  chips: {
    flexDirection: "row",
    alignItems: "center",
    gap: SP.sm,
    flexWrap: "wrap",
  },
  soon: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(240,144,58,0.15)",
  },
  soonText: { color: C.saffron, fontSize: 12, fontWeight: "700" },
  place: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  placeText: { color: C.ink, fontSize: 15, lineHeight: 21 },
  cat: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(212,173,85,0.5)",
    backgroundColor: "rgba(212,173,85,0.1)",
  },
  catText: {
    color: C.gold,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  row: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  text: { color: C.ink, fontSize: 15, lineHeight: 21 },
  label: { color: C.muted, fontSize: 15, fontWeight: "600" },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(111,192,138,0.5)",
  },
  badgeFull: { backgroundColor: C.err, borderColor: C.err },
  badgeText: { color: C.ok, fontSize: 12, fontWeight: "700" },
  bar: {
    height: 6,
    borderRadius: 3,
    backgroundColor: C.line,
    overflow: "hidden",
  },
  fill: { height: 6, borderRadius: 3, backgroundColor: C.saffron },
  call: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: C.ok,
    alignItems: "center",
    justifyContent: "center",
  },
  meal: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: C.soft,
  },
  mealText: { color: C.ink, fontSize: 13, fontWeight: "600" },
  aud: { flexDirection: "row", alignItems: "center", gap: 4 },
  audText: { color: C.muted, fontSize: 13, fontWeight: "600" },
  maps: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 36,
    paddingHorizontal: SP.md,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(212,173,85,0.5)",
  },
  mapsText: { color: C.gold, fontSize: 14, fontWeight: "700" },
});
