import { swamyStage } from './swamy-stage';
import type { Locale } from '../i18n';
import { fromDay } from './dates';

/** A Guruswami tag on one Deeksha. A label only: it shares nothing. */
export type GuruTag = { id: string; name: string; code: string | null; from: string; to: string | null };
/** One Deeksha as GET /deeksha gives it. `number` already counts the Deekshas before the app. */
export type DeekshaRec = {
  id: string;
  number: number;
  title: string;
  status: 'ACTIVE' | 'COMPLETED';
  startDate: string;
  yatraDate: string | null;
  endDate: string | null;
  notes: string;
  niyamalu: string[];
  dayNumber: number | null;
  guruTags: GuruTag[];
};
export type DeekshaView = { priorDeekshas: number; active: DeekshaRec | null; records: DeekshaRec[] };

/** The Swami's link to a Guruswami, from GET /associations. */
export type Share = { deeksha: boolean; pooja: boolean; niyamam: boolean; irumudi: boolean; history: boolean };
export type Association = { id: string; status: 'PENDING' | 'ACTIVE'; guru: { code: string; name: string; location: string }; share: Share };
/** A Guruswami's public card, from /gurus/lookup and /gurus/nearby. */
export type GuruCard = { code: string; name: string; location: string; intro: string; pilgrimages?: number; sinceYear?: number; members?: number; autoApprove: boolean; withinKm?: number };

/** What a Swami can share. Daily pooja is no longer separate: Ushahkala and Sandhyakala Pooja are shared as Niyamalu. */
export const SHARE_KEYS: (keyof Share)[] = ['deeksha', 'niyamam', 'irumudi', 'history'];
export const ALL_SHARED: Share = { deeksha: true, pooja: true, niyamam: true, irumudi: true, history: true };
export const shareLabel = (t: Locale, k: keyof Share): [string, string] =>
  ({
    deeksha: [t.shDeeksha, t.shDeekshaSub],
    pooja: ['', ''],
    niyamam: [t.shNia, t.shNiaSub],
    irumudi: [t.shIrumudi, t.shIrumudiSub],
    history: [t.shHistory, t.shHistorySub],
  })[k] as [string, string];

/** Starting practices for a new Deeksha, all ticked. The Swami can untick any and add their own. */
export const NIYAMALU_CHOICES = ['Ushahkala Pooja', 'Sandhyakala Pooja', 'Saranu Ghosha Chanting', 'Sattvic food only'];

/** The Swamy title for a Deeksha number, from the 18-year cycle (see lib/swamy-stage). */
export const titleFor = (n: number, t: Locale): string | null => (n >= 1 ? swamyStage(n, t).title : null);
/** The title to show: what the record carries, else the title for its number, else Swami. */
export const recTitle = (r: { title: string; number: number }, t: Locale) => r.title || titleFor(r.number, t) || t.swami;
/** Every Deeksha so far, the active one included. */
export const deekshaCount = (v: DeekshaView) => v.priorDeekshas + v.records.length + (v.active ? 1 : 0);

/** "19 Dec 2026", with the month in the app's language. */
export const fmtDay = (day: string | null | undefined, t: Locale) => {
  if (!day) return '';
  const d = fromDay(day);
  return `${d.getDate()} ${t.months[d.getMonth()]} ${d.getFullYear()}`;
};