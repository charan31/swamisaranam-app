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

export const SHARE_KEYS: (keyof Share)[] = ['deeksha', 'pooja', 'niyamam', 'irumudi', 'history'];
export const ALL_SHARED: Share = { deeksha: true, pooja: true, niyamam: true, irumudi: true, history: true };
export const shareLabel = (t: Locale, k: keyof Share): [string, string] =>
  ({
    deeksha: [t.shDeeksha, t.shDeekshaSub],
    pooja: [t.shPooja, t.shPoojaSub],
    niyamam: [t.shNia, t.shNiaSub],
    irumudi: [t.shIrumudi, t.shIrumudiSub],
    history: [t.shHistory, t.shHistorySub],
  })[k] as [string, string];

/** Starting practices for a new Deeksha; the first five start ticked. Sample practices, not reviewed content. */
export const NIYAMALU_CHOICES = ['Dawn bath and pooja', 'Black dress', 'Evening bhajan', 'Sattvic food only', 'No footwear', 'Daily Saranam chanting'];

// Titles for a Deeksha number come from the language file (t.titles). Only the first two are given; others are
// added after a religious content reviewer checks them.
export const titleFor = (n: number, t: Locale): string | null => t.titles[n] ?? null;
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