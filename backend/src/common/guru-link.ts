import type { PrismaService } from '../prisma.service';
import { fromDate, todayIST, toDate } from './dates';

/**
 * A Swami has one Guruswami, the same in Profile (My Guruswami) and on the current Deeksha (its Guruswami tag).
 *
 * The link in Profile is the source: when it becomes ACTIVE the Guruswami is tagged on the active Deeksha, and when
 * it ends the tag is closed. Tagging from the Deeksha goes through the link (see DeekshaController.tag), so the two
 * never disagree. A Guruswami who is not on the app can only be a tag, as there is no one to link to.
 * Completed Deekshas keep their tags as history.
 */

/** Closes the active Deeksha's open tag today. A tag that only started today is removed instead of kept as history. */
export async function closeOpenTag(prisma: PrismaService, deekshaId: string) {
  const open = await prisma.deekshaGuruTag.findFirst({ where: { deekshaId, toDate: null } });
  if (!open) return;
  const today = todayIST();
  if (fromDate(open.fromDate)! >= today) await prisma.deekshaGuruTag.delete({ where: { id: open.id } });
  else await prisma.deekshaGuruTag.update({ where: { id: open.id }, data: { toDate: toDate(today) } });
}

/**
 * Tags the Swami's linked (ACTIVE) Guruswami on their active Deeksha, unless that Guruswami is already the open tag.
 * The tag starts on the Deeksha's start date when it has no tag yet, else today (or on `from`, when given).
 */
export async function tagLinkedGuru(prisma: PrismaService, swamiId: string, from?: string) {
  const d = await prisma.deekshaRecord.findFirst({ where: { userId: swamiId, status: 'ACTIVE' }, include: { guruTags: true } });
  if (!d) return;
  const link = await prisma.association.findFirst({
    where: { swamiId, status: 'ACTIVE', guru: { status: 'ACTIVE', guruProfile: { is: { active: true } } } },
    orderBy: { decidedAt: 'desc' },
    select: { guruId: true, guru: { select: { displayName: true } } },
  });
  if (!link) return;
  const open = d.guruTags.find((t) => !t.toDate);
  if (open?.guruUserId === link.guruId) return;
  const start = fromDate(d.startDate)!;
  const today = todayIST();
  let day = from ?? (d.guruTags.length === 0 ? start : today);
  if (day < start) day = start;
  if (open && fromDate(open.fromDate)! > day) day = fromDate(open.fromDate)!;
  if (open) {
    if (fromDate(open.fromDate)! >= day) await prisma.deekshaGuruTag.delete({ where: { id: open.id } });
    else await prisma.deekshaGuruTag.update({ where: { id: open.id }, data: { toDate: toDate(day) } });
  }
  await prisma.deekshaGuruTag.create({ data: { deekshaId: d.id, guruUserId: link.guruId, guruName: link.guru.displayName || 'Guru Swamy', fromDate: toDate(day) } });
}

/** Closes the active Deeksha's tag of this Guruswami, after the link to them ended. */
export async function untagGuru(prisma: PrismaService, swamiId: string, guruId: string) {
  const d = await prisma.deekshaRecord.findFirst({ where: { userId: swamiId, status: 'ACTIVE', guruTags: { some: { toDate: null, guruUserId: guruId } } }, select: { id: true } });
  if (d) await closeOpenTag(prisma, d.id);
}

/** Ends the Swami's PENDING and ACTIVE links, except to `keepGuruId`, and closes the matching tags. */
export async function endOtherLinks(prisma: PrismaService, swamiId: string, keepGuruId: string | null) {
  const links = await prisma.association.findMany({ where: { swamiId, status: { in: ['PENDING', 'ACTIVE'] }, ...(keepGuruId ? { guruId: { not: keepGuruId } } : {}) }, select: { id: true, guruId: true } });
  if (!links.length) return;
  await prisma.association.updateMany({
    where: { id: { in: links.map((l) => l.id) } },
    data: { status: 'ENDED', endedAt: new Date(), shareDeeksha: false, sharePooja: false, shareNiyamam: false, shareIrumudi: false, shareHistory: false },
  });
  for (const l of links) await untagGuru(prisma, swamiId, l.guruId);
}
