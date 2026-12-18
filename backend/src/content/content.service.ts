import { Injectable } from '@nestjs/common';
import { ContentItem } from '../generated/prisma/client';
import { PrismaService } from '../prisma.service';
import { daysBetween, fromDate, toDate } from '../common/dates';

export const CATEGORIES = ['SARANAM', 'THOUGHT', 'STORY', 'TATTVAM', 'BHAJAN', 'TRIVIA'] as const;

/** What a Swami may see of an item. Review details stay on the admin side. */
export const publicItem = (c: ContentItem) => ({
  id: c.id,
  category: c.category,
  titleTe: c.titleTe,
  titleEn: c.titleEn,
  textTe: c.textTe,
  textEn: c.textEn,
  transliteration: c.transliteration,
  meaningTe: c.meaningTe,
  audioRef: c.audioRef,
  imageRef: c.imageRef,
  source: c.source,
});

@Injectable()
export class ContentService {
  constructor(private prisma: PrismaService) {}

  /**
   * Choice rule for one category on one day:
   *  1. an approved item tied to that day's festival,
   *  2. an approved item scheduled for that exact date,
   *  3. otherwise the evergreen items take turns, one per day.
   * Only APPROVED items inside their publish window are considered.
   */
  async pickAll(day: string) {
    const d = toDate(day);
    const [items, fest] = await Promise.all([
      this.prisma.contentItem.findMany({
        where: { status: 'APPROVED', publishFrom: { lte: d }, OR: [{ expireOn: null }, { expireOn: { gte: d } }] },
        orderBy: [{ publishFrom: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.festival.findUnique({ where: { day: d } }),
    ]);
    const out: Record<string, ContentItem | null> = {};
    for (const cat of CATEGORIES) {
      const L = items.filter((c) => c.category === cat);
      let pick: ContentItem | undefined;
      if (fest) pick = L.find((c) => c.festival === fest.name);
      if (!pick) pick = L.find((c) => c.onDate && fromDate(c.onDate) === day);
      if (!pick) {
        const ev = L.filter((c) => !c.festival && !c.onDate);
        if (ev.length) pick = ev[((daysBetween('2026-01-01', day) % ev.length) + ev.length) % ev.length];
      }
      out[cat] = pick ?? null;
    }
    return { festival: fest?.name ?? null, picks: out };
  }
}
