import type { Locale } from '../i18n';
// Days are plain YYYY-MM-DD strings, the same as the server.
const pad = (n: number) => String(n).padStart(2, '0');
export const toDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromDay = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const todayLocal = () => toDay(new Date());
/** The day n days after a YYYY-MM-DD day. */
export const addDays = (day: string, n: number) => {
  const d = fromDay(day);
  d.setDate(d.getDate() + n);
  return toDay(d);
};
export const daysUntil = (day: string) => Math.round((fromDay(day).getTime() - fromDay(todayLocal()).getTime()) / 864e5);
/** "19 Dec", with the month in the app's language. */
export const dayMonth = (day: string, t: Locale) => {
  const d = fromDay(day);
  return `${d.getDate()} ${t.months[d.getMonth()]}`;
};

/** An event as the server sends it. */
export type Event = {
  id: string;
  title: string;
  startsAt: string | null;
  allDay: boolean;
  when: string;
  venue: string;
  /** The city or area picked from the suggestions, if any. */
  place: { id: string; name: string; state: string } | null;
  /** From the viewer's city, rounded up to 5 km. null when either has no place. */
  distanceKm: number | null;
  /** Who posted it: an administrator (for everyone), a Guru Swamy, or a Swami. */
  by: 'ADMIN' | 'GURU' | 'SWAMI';
  /** The poster's name, for a Guru Swamy's or a Swami's event. */
  guru: string | null;
  /** How many said interested / not interested. Everyone sees these. */
  interested: number;
  notInterested: number;
  myResponse: 'INTERESTED' | 'NOT_INTERESTED' | null;
  /** The viewer posted it (for admin events: the viewer is an admin). */
  own: boolean;
  /** What kind of gathering. Set on every Guru Swamy event; may be empty on an administrator's or an older event. */
  category: EventCategory | null;
  /** The most Swamis who can come. null: open to everyone. */
  capacity: number | null;
  hostName: string;
  hostPhone: string;
  mapsUrl: string;
  meals: EventMeal[];
  details: string;
  /** Shown to everyone nearby, not only the poster's group. */
  openToAll: boolean;
};
export type EventCategory = 'PADI_POOJA' | 'BHAJAN' | 'SPECIAL_POOJA';
export type EventMeal = 'BIKSHA' | 'ALPAHARAM';
export type Pulse = Pick<Event, 'id' | 'interested' | 'notInterested' | 'myResponse'>;

/** "Sat, 19 Dec, 6:00 PM" in India time, in the app's language. The same on every phone, whatever its time zone. */
export function formatEventTime(iso: string, allDay: boolean, t: Locale) {
  const d = new Date(Date.parse(iso) + 330 * 60000); // shift to India time, then read the UTC fields
  const day = `${t.weekdays[d.getUTCDay()]}, ${d.getUTCDate()} ${t.months[d.getUTCMonth()]}`;
  if (allDay) return day;
  const h = d.getUTCHours();
  const m = pad(d.getUTCMinutes());
  const h12 = h % 12 || 12;
  return `${day}, ${t.time(h12, m, h < 12)}`;
}

/** Where an event is: its venue and city ("Sri Ayyappa Temple, Miyapur, Hyderabad"), or "Venue to be confirmed". */
export function eventWhere(e: Pick<Event, 'venue' | 'place'>, t: Locale) {
  const city = e.place?.name ?? '';
  const venue = e.venue.trim();
  // A venue that already names its city is not repeated.
  const parts = [venue, city && !venue.toLowerCase().includes(city.split(',')[0].toLowerCase()) ? city : ''].filter(Boolean);
  return parts.join(', ') || t.venueTbc;
}

/** The event's place line with its distance: "Sri Ayyappa Temple, Miyapur · 5 km away". */
export const eventWhereNear = (e: Pick<Event, 'venue' | 'place' | 'distanceKm'>, t: Locale) =>
  e.distanceKm != null ? `${eventWhere(e, t)} · ${t.kmAway(e.distanceKm)}` : eventWhere(e, t);
