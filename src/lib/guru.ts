import { api } from './api';
import type { Locale } from '../i18n';
import type { Share } from './profile';

/** A link as the Guruswami sees it. Pending requests carry only the name and city. */
export type GuruLink = {
  id: string;
  status: 'PENDING' | 'ACTIVE';
  requestedAt: string;
  swami: { name: string; city: string | null };
  share?: Share;
};

/** What one Swami shares. A section is missing when the Swami keeps it private. */
export type Summary = {
  id: string;
  swami: { name: string; city: string | null };
  deeksha?: { number: number; title: string; startDate: string; yatraDate: string | null; dayNumber: number } | null;
  poojaToday?: boolean;
  niyamamToday?: { done: number; total: number } | null;
  history?: { number: number; title: string; startDate: string; endDate: string | null }[];
  irumudi?: { done: number; total: number };
};

export type Member = GuruLink & { share: Share; summary: Summary | null };

export type Notif = { id: string; type: 'POOJA_DONE' | 'NIYAMAM_DONE' | 'DEEKSHA_STARTED' | 'JOIN_REQUEST' | 'EVENT_POSTED' | 'JOIN_ACCEPTED' | 'JOIN_DECLINED'; text: string; createdAt: string; read: boolean };

export type IrumudiList = { shared: boolean; note?: string; updatedAt?: string; items: { id: string; text: string }[] };

export type Group = { members: Member[]; requests: GuruLink[] };

const NONE: Share = { deeksha: false, pooja: false, niyamam: false, irumudi: false, history: false };

let cache: { at: number; group: Group } | null = null;

/**
 * The Guruswami's Swamis with what each one shares, and the requests waiting.
 * Kept for 20 seconds so moving between Toolkit screens does not ask the server again for every Swami.
 */
export async function loadGroup(force = false): Promise<Group> {
  if (!force && cache && Date.now() - cache.at < 20_000) return cache.group;
  const links = await api<GuruLink[]>('GET', '/guru/associations');
  const active = links.filter((l) => l.status === 'ACTIVE');
  const sums = await Promise.all(active.map((l) => api<Summary>('GET', `/guru/associations/${l.id}/summary`).catch(() => null)));
  const group: Group = {
    members: active.map((l, i) => ({ ...l, share: l.share ?? NONE, summary: sums[i] })),
    requests: links.filter((l) => l.status === 'PENDING'),
  };
  cache = { at: Date.now(), group };
  return group;
}

/** Call after accepting, declining or removing someone. */
export const dropGroupCache = () => {
  cache = null;
};

/** "5 min ago", "3 h ago", "2 d ago". */
export function ago(iso: string, t: Locale) {
  const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (m < 60) return t.agoMin(m);
  const h = Math.floor(m / 60);
  if (h < 24) return t.agoHour(h);
  return t.agoDay(Math.floor(h / 24));
}

export const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

