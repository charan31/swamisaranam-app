import type { Locale } from '../i18n';

export type AppStatus = 'SUBMITTED' | 'MORE_INFO' | 'APPROVED' | 'REJECTED';

/** A Guruswami application as an administrator sees it. */
export type Application = {
  id: string;
  status: AppStatus;
  fullName: string;
  phone: string;
  location: string;
  deekshaCount: number;
  pilgrimageCount: number;
  firstPilgrimYear: number | null;
  experience: string;
  referees: string;
  decisionNote: string;
  submittedAt: string;
  reviewedAt: string | null;
};

export type AdminGuru = { userId: string; name: string; phone: string; code: string; active: boolean; location: string; pilgrimageCount: number; members: number };

export type Category = 'SARANAM' | 'THOUGHT' | 'STORY' | 'TATTVAM' | 'BHAJAN' | 'TRIVIA';
export type ContentStatus = 'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'WITHDRAWN';

export type ContentItem = {
  id: string;
  category: Category;
  status: ContentStatus;
  titleTe: string;
  titleEn: string;
  textTe: string;
  textEn: string;
  transliteration: string;
  meaningTe: string;
  audioRef: string;
  imageRef: string;
  source: string;
  reviewerName: string;
  publishFrom: string;
  expireOn: string | null;
  festival: string;
  onDate: string | null;
};

export const CATEGORIES: Category[] = ['SARANAM', 'THOUGHT', 'STORY', 'TATTVAM', 'BHAJAN', 'TRIVIA'];
export const catName = (c: Category, t: Locale) => t.categories[c] ?? c;

export const contentStatus = (t: Locale, s: ContentStatus) => (s === 'DRAFT' ? t.sDraft : s === 'IN_REVIEW' ? t.sReview : s === 'APPROVED' ? t.sApproved : t.sWithdrawn);

/** A date the server sends as a timestamp, as YYYY-MM-DD. */
export const day = (v: string | null | undefined) => (v ? String(v).slice(0, 10) : '');

/** Applications still waiting for an administrator. */
export const isOpen = (s: AppStatus) => s === 'SUBMITTED' || s === 'MORE_INFO';
