import type { PrismaService } from '../prisma.service';
import { todayIST, toDate } from './dates';

/** Trims, drops blanks and repeats (ignoring case), and keeps the order. */
export function cleanList(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const t = raw.trim().replace(/\s+/g, ' ');
    const k = t.toLowerCase();
    if (t && !seen.has(k)) {
      seen.add(k);
      out.push(t);
    }
  }
  return out;
}

/**
 * The Niyamalu set by each Guruswami this Swami is linked to (ACTIVE link, Guruswami still active), with the
 * Guruswami's name. A Swami follows all of them.
 */
export async function guruNiyamaluFor(prisma: PrismaService, swamiId: string) {
  const links = await prisma.association.findMany({
    where: { swamiId, status: 'ACTIVE', guru: { status: 'ACTIVE', guruProfile: { is: { active: true } } } },
    orderBy: { createdAt: 'asc' },
    select: { guru: { select: { displayName: true, guruProfile: { select: { code: true, niyamalu: true } } } } },
  });
  return links
    .map((l) => ({ name: l.guru.displayName || 'Guru Swamy', code: l.guru.guruProfile?.code ?? '', items: l.guru.guruProfile?.niyamalu ?? [] }))
    .filter((g) => g.items.length);
}

/** All the practices this Swami's Guruswamis set, as one list. */
export const mandatedFor = async (prisma: PrismaService, swamiId: string) => cleanList((await guruNiyamaluFor(prisma, swamiId)).flatMap((g) => g.items));

/** Puts the Guruswami's practices first, then the Swami's own, without repeats. */
export const withMandated = (mandated: string[], own: string[]) => cleanList([...mandated, ...own]);

/**
 * Adds the practices this Swami's Guruswamis set to the Swami's running Deeksha, if one is running. Practices already
 * there stay; nothing is removed, so today's ticks are kept. Today's total grows with the list.
 */
export async function applyGuruNiyamalu(prisma: PrismaService, swamiId: string) {
  const mandated = await mandatedFor(prisma, swamiId);
  if (!mandated.length) return;
  const d = await prisma.deekshaRecord.findFirst({ where: { userId: swamiId, status: 'ACTIVE' }, select: { id: true, niyamalu: true } });
  if (!d) return;
  const have = new Set(d.niyamalu.map((x) => x.toLowerCase()));
  const extra = mandated.filter((x) => !have.has(x.toLowerCase()));
  if (!extra.length) return;
  const items = [...d.niyamalu, ...extra].slice(0, 50);
  const day = toDate(todayIST());
  await prisma.$transaction([
    prisma.deekshaRecord.update({ where: { id: d.id }, data: { niyamalu: items } }),
    prisma.niyamamDay.updateMany({ where: { userId: swamiId, day }, data: { total: items.length } }),
  ]);
}
