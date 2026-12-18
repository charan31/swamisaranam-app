import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { PrismaService } from '../prisma.service';
import { AuthUser, CurrentUser } from '../common/auth';
import { addDays, daysBetween, fromDate, isDay, todayIST, toDate } from '../common/dates';
import { NotifyService } from '../common/notify.service';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

class StartDto {
  @IsOptional() @Matches(DAY) startDate?: string;
  @IsOptional() @Matches(DAY) yatraDate?: string;
  @IsOptional() @IsString() @MaxLength(60) title?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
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
  /** Code of a verified Guruswami on SwamiSaranam. Leave out for a Guruswami who is not on the app. */
  @IsOptional() @IsString() @MaxLength(20) guruCode?: string;
  @ValidateIf((o) => !o.guruCode) @IsString() @MaxLength(80) guruName?: string;
  @IsOptional() @Matches(DAY) fromDate?: string;
}
class PoojaDto {}
class NiyamamDto {
  @IsInt() @Min(0) @Max(50) done: number;
  @IsInt() @Min(1) @Max(50) total: number;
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
    const prior = (await this.prisma.user.findUniqueOrThrow({ where: { id: cu.id }, select: { priorDeekshas: true } })).priorDeekshas;
    try {
      const rec = await this.prisma.deekshaRecord.create({
        data: { userId: cu.id, sequence: (last?.sequence ?? 0) + 1, title: b.title ?? '', startDate: toDate(startDate), yatraDate: b.yatraDate ? toDate(b.yatraDate) : null, notes: b.notes ?? '' },
      });
      await this.notify.toGurus(cu.id, 'DEEKSHA_STARTED', (n) => `${n} started Deeksha ${prior + rec.sequence}`);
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
   * Tags a Guruswami on one Deeksha. Each Deeksha has its own tags and the tag can change during the Deeksha.
   * A tag is a label only. It does not create an association and gives the Guruswami no access to anything.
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
      const g = await this.prisma.guruProfile.findFirst({ where: { code: b.guruCode.trim().toUpperCase(), active: true, user: { status: 'ACTIVE' } }, include: { user: { select: { id: true, displayName: true } } } });
      if (!g) throw new NotFoundException('No verified Guruswami with that code.');
      guruUserId = g.userId;
      guruName = g.user.displayName || guruName || 'Guruswami';
    }
    if (!guruName) throw new BadRequestException('Give the Guruswami name.');
    const open = await this.prisma.deekshaGuruTag.findFirst({ where: { deekshaId: id, toDate: null } });
    if (open && fromDate(open.fromDate)! > from) throw new BadRequestException('The new tag cannot start before the current one.');
    await this.prisma.$transaction([
      this.prisma.deekshaGuruTag.updateMany({ where: { deekshaId: id, toDate: null }, data: { toDate: toDate(from) } }),
      this.prisma.deekshaGuruTag.create({ data: { deekshaId: id, guruUserId, guruName, fromDate: toDate(from) } }),
    ]);
    return this.view(cu.id);
  }

  @Delete('deeksha/:id/guru-tag')
  async untag(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const r = await this.own(cu.id, id);
    const end = r.endDate ? fromDate(r.endDate)! : todayIST();
    const res = await this.prisma.deekshaGuruTag.updateMany({ where: { deekshaId: id, toDate: null }, data: { toDate: toDate(end) } });
    if (!res.count) throw new NotFoundException('There is no current Guruswami tag.');
    return this.view(cu.id);
  }

  @Get('pooja/today')
  async poojaToday(@CurrentUser() cu: AuthUser) {
    const day = todayIST();
    const r = await this.prisma.poojaDay.findUnique({ where: { userId_day: { userId: cu.id, day: toDate(day) } } });
    return { day, done: !!r };
  }

  /** Marks today's daily pooja done. Repeating it changes nothing and sends no second notification. */
  @Put('pooja/today')
  async poojaDone(@CurrentUser() cu: AuthUser, @Body() _b: PoojaDto) {
    const day = todayIST();
    const res = await this.prisma.poojaDay.createMany({ data: [{ userId: cu.id, day: toDate(day) }], skipDuplicates: true });
    if (res.count === 1) await this.notify.toGurus(cu.id, 'POOJA_DONE', (n) => `${n} completed today’s daily pooja`);
    return { day, done: true };
  }

  @Put('niyamam/today')
  async niyamam(@CurrentUser() cu: AuthUser, @Body() b: NiyamamDto) {
    if (b.done > b.total) throw new BadRequestException('Done cannot be more than the total.');
    const day = toDate(todayIST());
    const before = await this.prisma.niyamamDay.findUnique({ where: { userId_day: { userId: cu.id, day } } });
    await this.prisma.niyamamDay.upsert({ where: { userId_day: { userId: cu.id, day } }, create: { userId: cu.id, day, done: b.done, total: b.total }, update: { done: b.done, total: b.total } });
    const wasComplete = !!before && before.done >= before.total;
    if (b.done === b.total && !wasComplete) await this.notify.toGurus(cu.id, 'NIYAMAM_DONE', (n) => `${n} finished all ${b.total} Niyamalu today`);
    return { day: fromDate(day), done: b.done, total: b.total };
  }
}
