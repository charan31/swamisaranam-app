import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { PrismaService } from '../prisma.service';
import { NotifyService } from '../common/notify.service';
import { freeGuruCode } from '../common/guru-code';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { fromDate, isDay, addDays, todayIST, toDate } from '../common/dates';
import { CATEGORIES, ContentService } from '../content/content.service';
import { EventDto, eventData, eventInclude, eventOrder, shapeEvent, shapeEvents, upcoming } from '../common/events';
import { ContentCategory, ContentStatus, Prisma } from '../generated/prisma/client';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

class DecisionDto {
  @IsIn(['APPROVE', 'REJECT', 'MORE_INFO']) decision: 'APPROVE' | 'REJECT' | 'MORE_INFO';
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
class NoteDto {
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}
class ContentDto {
  @IsIn([...CATEGORIES]) category: ContentCategory;
  @IsOptional() @IsString() @MaxLength(120) titleTe?: string;
  @IsOptional() @IsString() @MaxLength(120) titleEn?: string;
  @IsOptional() @IsString() @MaxLength(4000) textTe?: string;
  @IsOptional() @IsString() @MaxLength(4000) textEn?: string;
  @IsOptional() @IsString() @MaxLength(4000) transliteration?: string;
  @IsOptional() @IsString() @MaxLength(4000) meaningTe?: string;
  @IsOptional() @IsString() @MaxLength(300) audioRef?: string;
  @IsOptional() @IsString() @MaxLength(300) imageRef?: string;
  @IsOptional() @IsString() @MaxLength(300) source?: string;
  @Matches(DAY) publishFrom: string;
  @IsOptional() @Matches(DAY) expireOn?: string;
  @IsOptional() @IsString() @MaxLength(80) festival?: string;
  @IsOptional() @Matches(DAY) onDate?: string;
}
class ContentPatchDto {
  @IsOptional() @IsIn([...CATEGORIES]) category?: ContentCategory;
  @IsOptional() @IsString() @MaxLength(120) titleTe?: string;
  @IsOptional() @IsString() @MaxLength(120) titleEn?: string;
  @IsOptional() @IsString() @MaxLength(4000) textTe?: string;
  @IsOptional() @IsString() @MaxLength(4000) textEn?: string;
  @IsOptional() @IsString() @MaxLength(4000) transliteration?: string;
  @IsOptional() @IsString() @MaxLength(4000) meaningTe?: string;
  @IsOptional() @IsString() @MaxLength(300) audioRef?: string;
  @IsOptional() @IsString() @MaxLength(300) imageRef?: string;
  @IsOptional() @IsString() @MaxLength(300) source?: string;
  @IsOptional() @Matches(DAY) publishFrom?: string;
  @IsOptional() @Matches(DAY) expireOn?: string;
  @IsOptional() @IsString() @MaxLength(80) festival?: string;
  @IsOptional() @Matches(DAY) onDate?: string;
}
class ApproveDto {
  /** Who reviewed the text. Required. Nothing is published without a named reviewer. */
  @IsString() @MinLength(3) @MaxLength(80) reviewerName: string;
  @IsOptional() @IsString() @MaxLength(300) source?: string;
}
class FestivalDto {
  @IsString() @MinLength(2) @MaxLength(80) name: string;
  @IsOptional() @IsString() @MaxLength(80) nameTe?: string;
}

@Roles('ADMIN')
@Controller('admin')
export class AdminController {
  constructor(private prisma: PrismaService, private content: ContentService, private notify: NotifyService) {}

  // ---------- Guruswami applications ----------

  @Get('applications')
  async applications(@Query('status') status?: string) {
    const st = ['SUBMITTED', 'MORE_INFO', 'APPROVED', 'REJECTED'].includes(status ?? '') ? (status as any) : undefined;
    const rows = await this.prisma.guruApplication.findMany({ where: { status: st }, orderBy: { submittedAt: 'asc' }, include: { user: { select: { phone: true } } } });
    return rows.map((a) => ({
      id: a.id, status: a.status, fullName: a.fullName, phone: a.user.phone, location: a.location,
      deekshaCount: a.deekshaCount, pilgrimageCount: a.pilgrimageCount, firstPilgrimYear: a.firstPilgrimYear,
      experience: a.experience, referees: a.referees, decisionNote: a.decisionNote, submittedAt: a.submittedAt, reviewedAt: a.reviewedAt,
    }));
  }

  /**
   * The only way a user becomes a Guruswami. The server sets the role here. The applicant's own count is a claim
   * the reviewer checks, and a reviewer cannot decide their own application.
   */
  @Post('applications/:id/decision') @HttpCode(200)
  async decide(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: DecisionDto) {
    const a = await this.prisma.guruApplication.findUnique({ where: { id } });
    if (!a) throw new NotFoundException('Application not found.');
    if (a.userId === cu.id) throw new BadRequestException('You cannot decide your own application.');
    if (a.status === 'APPROVED') throw new ConflictException('Already approved.');
    if (b.decision !== 'APPROVE' && !(b.note ?? '').trim()) throw new BadRequestException('Give the applicant a reason or say what is needed.');
    const now = new Date();
    if (b.decision !== 'APPROVE') {
      await this.prisma.$transaction([
        this.prisma.guruApplication.update({ where: { id }, data: { status: b.decision === 'REJECT' ? 'REJECTED' : 'MORE_INFO', decisionNote: b.note!.trim(), reviewerId: cu.id, reviewedAt: now } }),
        this.prisma.auditLog.create({ data: { actorId: cu.id, action: 'GURU_APPLICATION_' + b.decision, targetType: 'GuruApplication', targetId: id, note: b.note!.trim() } }),
      ]);
      return { id, status: b.decision === 'REJECT' ? 'REJECTED' : 'MORE_INFO' };
    }
    for (let i = 0; i < 5; i++) {
      // Picked from the free numbers; two approvals at the same moment could still pick the same one, so retry.
      const code = await freeGuruCode(this.prisma);
      try {
        await this.prisma.$transaction([
          this.prisma.guruApplication.update({ where: { id }, data: { status: 'APPROVED', decisionNote: (b.note ?? '').trim(), reviewerId: cu.id, reviewedAt: now } }),
          this.prisma.user.update({ where: { id: a.userId }, data: { role: 'GURUSWAMI', displayName: a.fullName } }),
          this.prisma.guruProfile.upsert({
            where: { userId: a.userId },
            create: { userId: a.userId, code, location: a.location, pilgrimageCount: a.pilgrimageCount, firstPilgrimYear: a.firstPilgrimYear, approvedById: cu.id },
            update: { active: true, approvedById: cu.id },
          }),
          this.prisma.auditLog.create({ data: { actorId: cu.id, action: 'GURU_APPLICATION_APPROVE', targetType: 'GuruApplication', targetId: id, note: (b.note ?? '').trim() } }),
        ]);
        const g = await this.prisma.guruProfile.findUniqueOrThrow({ where: { userId: a.userId } });
        return { id, status: 'APPROVED', code: g.code };
      } catch (e: any) {
        if (e?.code === 'P2002' && String(e.meta?.target ?? e.message).includes('code')) continue; // code collision, try another
        throw e;
      }
    }
    throw new ConflictException('Could not create a unique code. Try again.');
  }

  // ---------- Guruswami directory ----------

  @Get('gurus')
  async gurus() {
    const rows = await this.prisma.guruProfile.findMany({ orderBy: { approvedAt: 'desc' }, include: { user: { select: { id: true, displayName: true, phone: true } } } });
    const counts = await this.prisma.association.groupBy({ by: ['guruId'], where: { status: 'ACTIVE' }, _count: { _all: true } });
    const cm = new Map(counts.map((c) => [c.guruId, c._count._all]));
    return rows.map((g) => ({ userId: g.userId, name: g.user.displayName, phone: g.user.phone, code: g.code, active: g.active, location: g.location, pilgrimageCount: g.pilgrimageCount, members: cm.get(g.userId) ?? 0, approvedAt: g.approvedAt, deactivatedNote: g.deactivatedNote }));
  }

  @Post('gurus/:userId/deactivate') @HttpCode(200)
  async deactivate(@CurrentUser() cu: AuthUser, @Param('userId', ParseUUIDPipe) userId: string, @Body() b: NoteDto) {
    const r = await this.prisma.guruProfile.updateMany({ where: { userId }, data: { active: false, appearInNearby: false, deactivatedNote: b.note ?? '' } });
    if (!r.count) throw new NotFoundException('Guru Swamy not found.');
    await this.prisma.auditLog.create({ data: { actorId: cu.id, action: 'GURU_DEACTIVATE', targetType: 'User', targetId: userId, note: b.note ?? '' } });
    return { userId, active: false };
  }

  @Post('gurus/:userId/reactivate') @HttpCode(200)
  async reactivate(@CurrentUser() cu: AuthUser, @Param('userId', ParseUUIDPipe) userId: string) {
    const r = await this.prisma.guruProfile.updateMany({ where: { userId }, data: { active: true, deactivatedNote: '' } });
    if (!r.count) throw new NotFoundException('Guru Swamy not found.');
    await this.prisma.auditLog.create({ data: { actorId: cu.id, action: 'GURU_REACTIVATE', targetType: 'User', targetId: userId } });
    return { userId, active: true };
  }

  // ---------- content ----------

  @Get('content')
  list(@Query('status') status?: string, @Query('category') category?: string) {
    return this.prisma.contentItem.findMany({
      where: { status: (['DRAFT', 'IN_REVIEW', 'APPROVED', 'WITHDRAWN'].includes(status ?? '') ? status : undefined) as ContentStatus | undefined, category: (CATEGORIES as readonly string[]).includes(category ?? '') ? (category as ContentCategory) : undefined },
      orderBy: [{ publishFrom: 'desc' }, { createdAt: 'desc' }],
    });
  }

  private data(b: Partial<ContentDto>) {
    const { publishFrom, expireOn, onDate, ...rest } = b;
    for (const v of [publishFrom, expireOn, onDate]) if (v && !isDay(v)) throw new BadRequestException("Please enter a valid date.");
    return { ...rest, ...(publishFrom ? { publishFrom: toDate(publishFrom) } : {}), ...(expireOn ? { expireOn: toDate(expireOn) } : {}), ...(onDate ? { onDate: toDate(onDate) } : {}) };
  }

  @Post('content')
  create(@CurrentUser() cu: AuthUser, @Body() b: ContentDto) {
    // New items are always drafts. Only the approve step publishes.
    return this.prisma.contentItem.create({ data: { ...(this.data(b) as Prisma.ContentItemUncheckedCreateInput), status: 'DRAFT', createdById: cu.id } });
  }

  @Patch('content/:id')
  async patch(@Param('id', ParseUUIDPipe) id: string, @Body() b: ContentPatchDto) {
    const c = await this.prisma.contentItem.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('This is no longer available.');
    // Any edit to an approved or in-review item cancels the review. It returns to draft and leaves the daily pick.
    const reset = c.status === 'APPROVED' || c.status === 'IN_REVIEW' ? { status: 'DRAFT' as const, reviewerName: '', reviewedAt: null } : {};
    return this.prisma.contentItem.update({ where: { id }, data: { ...this.data(b as Partial<ContentDto>), ...reset } });
  }

  @Post('content/:id/submit') @HttpCode(200)
  async submit(@Param('id', ParseUUIDPipe) id: string) {
    const c = await this.prisma.contentItem.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('This is no longer available.');
    if (c.status !== 'DRAFT' && c.status !== 'WITHDRAWN') throw new ConflictException('Only a draft can be sent for review.');
    if (!(c.textTe.trim() || c.textEn.trim())) throw new BadRequestException('Add the text first.');
    return this.prisma.contentItem.update({ where: { id }, data: { status: 'IN_REVIEW' } });
  }

  @Post('content/:id/approve') @HttpCode(200)
  async approve(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: ApproveDto) {
    const c = await this.prisma.contentItem.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('This is no longer available.');
    if (c.status !== 'IN_REVIEW') throw new ConflictException('Send the item for review before approving it.');
    const source = (b.source ?? c.source).trim();
    if (!source) throw new BadRequestException('Record where the text comes from.');
    const r = await this.prisma.contentItem.update({ where: { id }, data: { status: 'APPROVED', reviewerName: b.reviewerName.trim(), reviewedAt: new Date(), source } });
    await this.prisma.auditLog.create({ data: { actorId: cu.id, action: 'CONTENT_APPROVE', targetType: 'ContentItem', targetId: id, note: `Reviewer: ${b.reviewerName.trim()}` } });
    return r;
  }

  @Post('content/:id/withdraw') @HttpCode(200)
  async withdraw(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const r = await this.prisma.contentItem.updateMany({ where: { id, status: { in: ['APPROVED', 'IN_REVIEW'] } }, data: { status: 'WITHDRAWN' } });
    if (!r.count) throw new NotFoundException('Nothing to withdraw.');
    await this.prisma.auditLog.create({ data: { actorId: cu.id, action: 'CONTENT_WITHDRAW', targetType: 'ContentItem', targetId: id } });
    return { id, status: 'WITHDRAWN' };
  }

  /** What each day would show, for the next N days. Lets an editor check the schedule before it goes out. */
  @Get('content/schedule')
  async schedule(@Query('from') from?: string, @Query('days') days = '14') {
    const start = from && isDay(from) ? from : todayIST();
    const n = Math.min(Math.max(parseInt(days, 10) || 14, 1), 60);
    const out = [];
    for (let i = 0; i < n; i++) {
      const day = addDays(start, i);
      const { festival, picks } = await this.content.pickAll(day);
      out.push({ date: day, festival, picks: Object.fromEntries(Object.entries(picks).map(([k, v]) => [k, v ? { id: v.id, title: v.titleEn || v.titleTe } : null])) });
    }
    return out;
  }

  /** Totals per item and kind. There is no per-person data to report. */
  @Get('content/engagement')
  async engagement(@Query('from') from?: string, @Query('to') to?: string) {
    const f = from && isDay(from) ? toDate(from) : toDate(addDays(todayIST(), -30));
    const t = to && isDay(to) ? toDate(to) : toDate(todayIST());
    const rows = await this.prisma.contentEngagementDaily.groupBy({ by: ['contentId', 'kind'], where: { day: { gte: f, lte: t } }, _sum: { count: true } });
    return rows.map((r) => ({ contentId: r.contentId, kind: r.kind, total: r._sum.count ?? 0 }));
  }

  // ---------- events for everyone ----------

  /** Upcoming events administrators posted. Events whose date has passed are not listed anywhere. */
  @Get('events')
  async events(@CurrentUser() cu: AuthUser) {
    const rows = await this.prisma.communityEvent.findMany({ where: { AND: [{ scope: 'ALL' }, upcoming()] }, orderBy: eventOrder, take: 200, include: eventInclude });
    return shapeEvents(this.prisma, rows, cu);
  }

  @Post('events')
  async addEvent(@CurrentUser() cu: AuthUser, @Body() b: EventDto) {
    const e = await this.prisma.communityEvent.create({ data: { authorId: cu.id, scope: 'ALL', ...(await eventData(this.prisma, b)) }, include: eventInclude });
    await this.prisma.auditLog.create({ data: { actorId: cu.id, action: 'EVENT_CREATE', targetType: 'CommunityEvent', targetId: e.id, note: e.title } });
    await this.notify.eventPosted({ authorId: cu.id, scope: 'ALL', title: e.title, place: e.place });
    return shapeEvent(e);
  }

  /** Changes an event for everyone. Every field is replaced, as on the form. Interest answers are kept. */
  @Patch('events/:id')
  async editEvent(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: EventDto) {
    const data = await eventData(this.prisma, b);
    const r = await this.prisma.communityEvent.updateMany({ where: { id, scope: 'ALL' }, data });
    if (!r.count) throw new NotFoundException('Event not found.');
    await this.prisma.auditLog.create({ data: { actorId: cu.id, action: 'EVENT_UPDATE', targetType: 'CommunityEvent', targetId: id, note: data.title } });
    return shapeEvent(await this.prisma.communityEvent.findUniqueOrThrow({ where: { id }, include: eventInclude }));
  }

  @Delete('events/:id') @HttpCode(200)
  async removeEvent(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const r = await this.prisma.communityEvent.deleteMany({ where: { id, scope: 'ALL' } });
    if (!r.count) throw new NotFoundException('This is no longer available.');
    await this.prisma.auditLog.create({ data: { actorId: cu.id, action: 'EVENT_DELETE', targetType: 'CommunityEvent', targetId: id } });
    return { id };
  }

  // ---------- festivals ----------

  @Get('festivals')
  async festivals() {
    return (await this.prisma.festival.findMany({ orderBy: { day: 'asc' } })).map((f) => ({ day: fromDate(f.day), name: f.name, nameTe: f.nameTe }));
  }

  @Put('festivals/:day')
  async festival(@Param('day') day: string, @Body() b: FestivalDto) {
    if (!isDay(day)) throw new BadRequestException('Please enter a valid date.');
    const name = b.name.trim();
    const nameTe = (b.nameTe ?? '').trim();
    const f = await this.prisma.festival.upsert({ where: { day: toDate(day) }, create: { day: toDate(day), name, nameTe }, update: { name, nameTe } });
    return { day: fromDate(f.day), name: f.name, nameTe: f.nameTe };
  }

  @Delete('festivals/:day') @HttpCode(200)
  async delFestival(@Param('day') day: string) {
    if (!isDay(day)) throw new BadRequestException('Please enter a valid date.');
    await this.prisma.festival.deleteMany({ where: { day: toDate(day) } });
    return { ok: true };
  }
}
