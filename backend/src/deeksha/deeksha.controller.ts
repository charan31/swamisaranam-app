import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { PrismaService } from '../prisma.service';
import { AuthUser, CurrentUser } from '../common/auth';
import { applyGuruNiyamalu, cleanList, mandatedFor, withMandated } from '../common/guru-niyamalu';
import { closeOpenTag, endOtherLinks, tagLinkedGuru } from '../common/guru-link';
import { daysBetween, fromDate, isDay, todayIST, toDate } from '../common/dates';
import { NotifyService } from '../common/notify.service';
import { normaliseGuruCode } from '../common/guru-code';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Starting list for a new Deeksha. The app offers these first, all ticked; the Swami can untick or add. */
export const DEFAULT_NIYAMALU = ['Ushahkala Pooja', 'Sandhyakala Pooja', 'Saranu Ghosha Chanting', 'Sattvic food only'];

class StartDto {
  @IsOptional() @Matches(DAY) startDate?: string;
  @IsOptional() @Matches(DAY) yatraDate?: string;
  @IsOptional() @IsString() @MaxLength(60) title?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  /** The Swami's practices for this Deeksha. Leave out for the starting list. */
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) @MaxLength(80, { each: true }) niyamalu?: string[];
}
class PatchDto {
  @IsOptional() @Matches(DAY) yatraDate?: string;
  @IsOptional() @IsString() @MaxLength(60) title?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}
class CompleteDto {
  @IsOptional() @Matches(DAY) endDate?: string;
}
class TagDto {
  /** Code of a verified Guruswami on Swamy Connect. Leave out for a Guruswami who is not on the app. */
  @IsOptional() @IsString() @MaxLength(20) guruCode?: string;
  @ValidateIf((o) => !o.guruCode) @IsString() @MaxLength(80) guruName?: string;
  @IsOptional() @Matches(DAY) fromDate?: string;
}
class PoojaDto {}
class NiyamamDto {
  /** Names of the practices ticked today. The server works out the counts. */
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) @MaxLength(80, { each: true }) doneItems?: string[];
  /** Counts only. Kept for older clients that have no list. */
  @IsOptional() @IsInt() @Min(0) @Max(50) done?: number;
  @IsOptional() @IsInt() @Min(1) @Max(50) total?: number;
}
class NiyamaluDto {
  @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) @MaxLength(80, { each: true }) items: string[];
}

@Controller()
export class DeekshaController {
  constructor(private prisma: PrismaService, private notify: NotifyService) {}

  private async view(userId: string) {
    const [u, recs] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { priorDeekshas: true } }),
      this.prisma.deekshaRecord.findMany({ where: { userId }, orderBy: { sequence: 'asc' }, include: { guruTags: { orderBy: { fromDate: 'asc' } } } }),
    ]);
    const codes = new Map(
      (await this.prisma.guruProfile.findMany({ where: { userId: { in: recs.flatMap((r) => r.guruTags.map((t) => t.guruUserId).filter((x): x is string => !!x)) } }, select: { userId: true, code: true } })).map((g) => [g.userId, g.code]),
    );
    const today = todayIST();
    const shape = (r: (typeof recs)[number]) => ({
      id: r.id,
      number: u.priorDeekshas + r.sequence,
      title: r.title,
      status: r.status,
      startDate: fromDate(r.startDate),
      yatraDate: fromDate(r.yatraDate),
      endDate: fromDate(r.endDate),
      notes: r.notes,
      niyamalu: r.niyamalu,
      dayNumber: r.status === 'ACTIVE' ? Math.max(1, daysBetween(fromDate(r.startDate)!, today) + 1) : null,
      guruTags: r.guruTags.map((t) => ({ id: t.id, name: t.guruName, code: t.guruUserId ? codes.get(t.guruUserId) ?? null : null, from: fromDate(t.fromDate), to: fromDate(t.toDate) })),
    });
    const all = recs.map(shape);
    return { priorDeekshas: u.priorDeekshas, active: all.find((r) => r.status === 'ACTIVE') ?? null, records: all.filter((r) => r.status === 'COMPLETED') };
  }

  @Get('deeksha')
  list(@CurrentUser() cu: AuthUser) {
    return this.view(cu.id);
  }

  @Post('deeksha')
  async start(@CurrentUser() cu: AuthUser, @Body() b: StartDto) {
    const today = todayIST();
    const startDate = b.startDate ?? today;
    if (!isDay(startDate) || startDate > today) throw new BadRequestException('Start date cannot be in the future.');
    if (b.yatraDate && (!isDay(b.yatraDate) || b.yatraDate < startDate)) throw new BadRequestException('Yatra date must be on or after the start date.');
    const last = await this.prisma.deekshaRecord.findFirst({ where: { userId: cu.id }, orderBy: { sequence: 'desc' } });
    if (last?.status === 'ACTIVE') throw new ConflictException('You already have an active Deeksha.');
    let chosen = b.niyamalu ? cleanList(b.niyamalu) : [];
    if (chosen.length === 0) chosen.push(...DEFAULT_NIYAMALU);
    // The practices set by the Swami's Guruswami are always part of the Deeksha, first in the list.
    chosen = withMandated(await mandatedFor(this.prisma, cu.id), chosen).slice(0, 50);
    const prior = (await this.prisma.user.findUniqueOrThrow({ where: { id: cu.id }, select: { priorDeekshas: true } })).priorDeekshas;
    try {
      const rec = await this.prisma.deekshaRecord.create({
        data: { userId: cu.id, sequence: (last?.sequence ?? 0) + 1, title: b.title ?? '', startDate: toDate(startDate), yatraDate: b.yatraDate ? toDate(b.yatraDate) : null, notes: b.notes ?? '', niyamalu: chosen },
      });
      await this.notify.toGurus(cu.id, 'DEEKSHA_STARTED', (n) => `${n} started Deeksha ${prior + rec.sequence}`);
      // The Guruswami in Profile is this Deeksha's Guruswami from its first day.
      await tagLinkedGuru(this.prisma, cu.id);
    } catch (e: any) {
      if (e?.code === 'P2002') throw new ConflictException('You already have an active Deeksha.');
      throw e;
    }
    return this.view(cu.id);
  }

  private async own(userId: string, id: string) {
    const r = await this.prisma.deekshaRecord.findFirst({ where: { id, userId } });
    if (!r) throw new NotFoundException('Deeksha not found.');
    return r;
  }

  @Patch('deeksha/:id')
  async patch(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: PatchDto) {
    const r = await this.own(cu.id, id);
    if (b.yatraDate && b.yatraDate < fromDate(r.startDate)!) throw new BadRequestException('Yatra date must be on or after the start date.');
    await this.prisma.deekshaRecord.update({ where: { id }, data: { title: b.title, notes: b.notes, yatraDate: b.yatraDate ? toDate(b.yatraDate) : undefined } });
    return this.view(cu.id);
  }

  @Post('deeksha/:id/complete') @HttpCode(200)
  async complete(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: CompleteDto) {
    const r = await this.own(cu.id, id);
    if (r.status !== 'ACTIVE') throw new ConflictException('This Deeksha is already complete.');
    const end = b.endDate ?? todayIST();
    if (!isDay(end) || end < fromDate(r.startDate)! || end > todayIST()) throw new BadRequestException('End date must fall between the start date and today.');
    await this.prisma.$transaction([
      this.prisma.deekshaRecord.update({ where: { id }, data: { status: 'COMPLETED', endDate: toDate(end) } }),
      // Close any open Guruswami tag on the day the Deeksha ends.
      this.prisma.deekshaGuruTag.updateMany({ where: { deekshaId: id, toDate: null }, data: { toDate: toDate(end) } }),
    ]);
    return this.view(cu.id);
  }

  /**
   * Sets the Guruswami of a Deeksha. On the current Deeksha this is the Swami's Guruswami, the same as in Profile
   * (see common/guru-link): a Guruswami on the app becomes the Swami's linked Guruswami (a join request, or joined at
   * once if they approve automatically), and the tag follows once the link is ACTIVE. Any other Guruswami link ends.
   * A Guruswami who is not on the app is a tag only, and also ends the link to a Guruswami on the app.
   * On a completed Deeksha the tag is a label for its history and changes no link.
   */
  @Post('deeksha/:id/guru-tag')
  async tag(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: TagDto) {
    const r = await this.own(cu.id, id);
    const from = b.fromDate ?? todayIST();
    const start = fromDate(r.startDate)!;
    const cap = r.endDate ? fromDate(r.endDate)! : todayIST();
    if (!isDay(from) || from < start || from > cap) throw new BadRequestException('The date must fall inside this Deeksha.');
    let guruUserId: string | null = null;
    let guruName = (b.guruName ?? '').trim();
    if (b.guruCode) {
      const g = await this.prisma.guruProfile.findFirst({ where: { code: normaliseGuruCode(b.guruCode), active: true, user: { status: 'ACTIVE' } }, include: { user: { select: { id: true, displayName: true } } } });
      if (!g) throw new NotFoundException('No verified Guru Swamy with that code.');
      guruUserId = g.userId;
      guruName = g.user.displayName || guruName || 'Guru Swamy';
      if (r.status === 'ACTIVE') {
        let link = await this.prisma.association.findFirst({ where: { swamiId: cu.id, guruId: g.userId, status: { in: ['PENDING', 'ACTIVE'] } } });
        if (!link) {
          // The same as joining from Profile, with everything shared; the Swami can change sharing under My Guruswami.
          link = await this.prisma.association.create({
            data: { swamiId: cu.id, guruId: g.userId, via: 'CODE', status: g.autoApprove ? 'ACTIVE' : 'PENDING', decidedAt: g.autoApprove ? new Date() : null, shareDeeksha: true, sharePooja: true, shareNiyamam: true, shareIrumudi: true, shareHistory: true },
          });
          await this.notify.joinRequest(cu.id, g.userId, link.status === 'ACTIVE');
          if (link.status === 'ACTIVE') await applyGuruNiyamalu(this.prisma, cu.id);
        }
        // Tag first, so the earlier Guruswami's tag closes on the chosen date. A request waiting for the Guruswami
        // is tagged when they accept it; until then the earlier tag closes today, with the earlier link.
        if (link.status === 'ACTIVE') await tagLinkedGuru(this.prisma, cu.id, from);
        await endOtherLinks(this.prisma, cu.id, g.userId);
        return this.view(cu.id);
      }
    }
    if (!guruName) throw new BadRequestException('Give the Guru Swamy name.');
    const open = await this.prisma.deekshaGuruTag.findFirst({ where: { deekshaId: id, toDate: null } });
    if (open && fromDate(open.fromDate)! > from) throw new BadRequestException('The new tag cannot start before the current one.');
    await this.prisma.$transaction([
      this.prisma.deekshaGuruTag.updateMany({ where: { deekshaId: id, toDate: null }, data: { toDate: toDate(from) } }),
      this.prisma.deekshaGuruTag.create({ data: { deekshaId: id, guruUserId, guruName, fromDate: toDate(from) } }),
    ]);
    // A Guruswami not on the app replaces the linked one on the current Deeksha, so that link ends too.
    if (r.status === 'ACTIVE') await endOtherLinks(this.prisma, cu.id, null);
    return this.view(cu.id);
  }

  @Delete('deeksha/:id/guru-tag')
  async untag(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const r = await this.own(cu.id, id);
    const end = r.endDate ? fromDate(r.endDate)! : todayIST();
    // On the current Deeksha, removing a Guruswami on the app also ends the link to them in Profile.
    if (r.status === 'ACTIVE') {
      const open = await this.prisma.deekshaGuruTag.findFirst({ where: { deekshaId: id, toDate: null } });
      if (!open) throw new NotFoundException('There is no current Guru Swamy tag.');
      if (open.guruUserId) await endOtherLinks(this.prisma, cu.id, null);
      await closeOpenTag(this.prisma, id);
      return this.view(cu.id);
    }
    const res = await this.prisma.deekshaGuruTag.updateMany({ where: { deekshaId: id, toDate: null }, data: { toDate: toDate(end) } });
    if (!res.count) throw new NotFoundException('There is no current Guru Swamy tag.');
    return this.view(cu.id);
  }

  @Get('pooja/today')
  async poojaToday(@CurrentUser() cu: AuthUser) {
    const day = todayIST();
    const r = await this.prisma.poojaDay.findUnique({ where: { userId_day: { userId: cu.id, day: toDate(day) } } });
    return { day, done: !!r };
  }

  /**
   * Marks today's daily pooja done, kept for older app versions. It sends no notification: daily pooja is tracked
   * as Niyamalu (Ushahkala and Sandhyakala Pooja), and the Guruswami hears about it through NIYAMAM_DONE.
   */
  @Put('pooja/today')
  async poojaDone(@CurrentUser() cu: AuthUser, @Body() _b: PoojaDto) {
    const day = todayIST();
    await this.prisma.poojaDay.createMany({ data: [{ userId: cu.id, day: toDate(day) }], skipDuplicates: true });
    return { day, done: true };
  }

  /** Replaces the list of practices on the active Deeksha. Today's ticks keep only the practices still in the list. */
  @Put('deeksha/:id/niyamalu')
  async setNiyamalu(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: NiyamaluDto) {
    const r = await this.own(cu.id, id);
    if (r.status !== 'ACTIVE') throw new ConflictException('Only your current Deeksha can be edited.');
    // A practice the Swami's Guruswami set cannot be dropped: it is put back.
    const items = withMandated(await mandatedFor(this.prisma, cu.id), cleanList(b.items)).slice(0, 50);
    if (items.length === 0) throw new BadRequestException('Keep at least one practice.');
    const day = toDate(todayIST());
    await this.prisma.$transaction(async (tx) => {
      await tx.deekshaRecord.update({ where: { id }, data: { niyamalu: items } });
      const today = await tx.niyamamDay.findUnique({ where: { userId_day: { userId: cu.id, day } } });
      if (today) {
        const keep = today.doneItems.filter((x) => items.includes(x));
        await tx.niyamamDay.update({ where: { userId_day: { userId: cu.id, day } }, data: { doneItems: keep, done: keep.length, total: items.length } });
      }
    });
    return this.view(cu.id);
  }

  @Get('niyamam/today')
  async niyamamToday(@CurrentUser() cu: AuthUser) {
    const day = toDate(todayIST());
    const [a, row] = await Promise.all([
      this.prisma.deekshaRecord.findFirst({ where: { userId: cu.id, status: 'ACTIVE' }, select: { niyamalu: true } }),
      this.prisma.niyamamDay.findUnique({ where: { userId_day: { userId: cu.id, day } } }),
    ]);
    const items = a?.niyamalu ?? [];
    const doneItems = (row?.doneItems ?? []).filter((x) => items.includes(x));
    return { day: fromDate(day), total: items.length, done: doneItems.length, doneItems };
  }

  @Put('niyamam/today')
  async niyamam(@CurrentUser() cu: AuthUser, @Body() b: NiyamamDto) {
    const day = toDate(todayIST());
    let done: number, total: number, doneItems: string[] | undefined;
    if (b.doneItems) {
      const a = await this.prisma.deekshaRecord.findFirst({ where: { userId: cu.id, status: 'ACTIVE' }, select: { niyamalu: true } });
      if (!a) throw new ConflictException('Start a Deeksha first.');
      doneItems = cleanList(b.doneItems);
      if (doneItems.some((x) => !a.niyamalu.includes(x))) throw new BadRequestException('One of those practices is not in your list.');
      done = doneItems.length;
      total = a.niyamalu.length;
    } else {
      if (b.done == null || b.total == null) throw new BadRequestException('Please check the details and try again.');
      if (b.done > b.total) throw new BadRequestException('Done cannot be more than the total.');
      done = b.done;
      total = b.total;
    }
    const before = await this.prisma.niyamamDay.findUnique({ where: { userId_day: { userId: cu.id, day } } });
    const items = doneItems ?? before?.doneItems ?? [];
    await this.prisma.niyamamDay.upsert({
      where: { userId_day: { userId: cu.id, day } },
      create: { userId: cu.id, day, done, total, doneItems: items },
      update: { done, total, ...(doneItems ? { doneItems } : {}) },
    });
    const wasComplete = !!before && before.done >= before.total;
    if (done === total && !wasComplete) await this.notify.toGurus(cu.id, 'NIYAMAM_DONE', (n) => `${n} finished all ${total} Niyamalu today`);
    return { day: fromDate(day), done, total, doneItems: items };
  }
}
