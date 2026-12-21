import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Inject } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { tagLinkedGuru, untagGuru } from '../common/guru-link';
import { NotifyService } from '../common/notify.service';
import { applyGuruNiyamalu, cleanList } from '../common/guru-niyamalu';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { APP_CONFIG, AppConfig } from '../common/config';
import { daysBetween, fromDate, todayIST, toDate } from '../common/dates';
import { EventDto, eventData, eventInclude, eventOrder, shapeEvent, shapeEvents, upcoming } from '../common/events';

/** Deekshas a Swami needs (earlier ones plus those in the app) before they can apply to be a Guru Swamy. */
export const MIN_GURU_DEEKSHAS = 5;

class ApplyDto {
  @IsString() @MinLength(2) @MaxLength(80) fullName: string;
  @IsString() @MinLength(2) @MaxLength(120) location: string;
  @IsInt() @Min(0) @Max(200) deekshaCount: number;
  @IsInt() @Min(0) @Max(200) pilgrimageCount: number;
  @IsOptional() @IsInt() @Min(1950) @Max(2100) firstPilgrimYear?: number;
  @IsString() @MinLength(10) @MaxLength(1000) experience: string;
  @IsOptional() @IsString() @MaxLength(1000) referees?: string;
}
class ProfileDto {
  @IsOptional() @IsString() @MaxLength(300) intro?: string;
  /** Pick a place from /v1/places. This sets the location text and the point used for nearby search. */
  @IsOptional() @IsUUID() placeId?: string;
  @IsOptional() @IsBoolean() showPilgrimages?: boolean;
  @IsOptional() @IsBoolean() showMemberCount?: boolean;
  @IsOptional() @IsBoolean() appearInNearby?: boolean;
  @IsOptional() @IsBoolean() notifyPooja?: boolean;
  @IsOptional() @IsBoolean() notifyNiyamam?: boolean;
  @IsOptional() @IsBoolean() notifyDeeksha?: boolean;
  @IsOptional() @IsBoolean() notifyRequest?: boolean;
  /** Approve join requests automatically. Requests already waiting stay for the Guruswami to decide. */
  @IsOptional() @IsBoolean() autoApprove?: boolean;
}
class NiyamaluDto {
  /** Up to 20 practices. An empty list stops setting any. */
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(80, { each: true }) items: string[];
}
class IrumudiDto {
  @IsOptional() @IsString() @MaxLength(300) note?: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(60) @IsString({ each: true }) @MaxLength(120, { each: true }) items: string[];
}

@Controller('guru')
export class GuruController {
  constructor(private prisma: PrismaService, @Inject(APP_CONFIG) private cfg: AppConfig, private notify: NotifyService) {}

  // ---------- application (any Swami) ----------

  @Post('applications') @Roles('SWAMI')
  async apply(@CurrentUser() cu: AuthUser, @Body() b: ApplyDto) {
    if (b.pilgrimageCount < this.cfg.minPilgrimages) {
      throw new BadRequestException(`At least ${this.cfg.minPilgrimages} completed Sabarimala pilgrimages are needed to apply.`);
    }
    // Only a Swami with at least MIN_GURU_DEEKSHAS Deekshas in the app (earlier ones plus those recorded) can apply.
    const [u, recorded] = await Promise.all([this.prisma.user.findUniqueOrThrow({ where: { id: cu.id }, select: { priorDeekshas: true } }), this.prisma.deekshaRecord.count({ where: { userId: cu.id } })]);
    if (u.priorDeekshas + recorded < MIN_GURU_DEEKSHAS) throw new BadRequestException(`At least ${MIN_GURU_DEEKSHAS} Deekshas are needed to apply to be a Guru Swamy.`);
    const ex = await this.prisma.guruApplication.findUnique({ where: { userId: cu.id } });
    if (ex && (ex.status === 'SUBMITTED' || ex.status === 'APPROVED')) throw new ConflictException('Your application is already ' + (ex.status === 'APPROVED' ? 'approved.' : 'under review.'));
    const data = { fullName: b.fullName, location: b.location, deekshaCount: b.deekshaCount, pilgrimageCount: b.pilgrimageCount, firstPilgrimYear: b.firstPilgrimYear ?? null, experience: b.experience, referees: b.referees ?? '' };
    // Resubmission after MORE_INFO or REJECTED goes back to the queue.
    const app = ex
      ? await this.prisma.guruApplication.update({ where: { id: ex.id }, data: { ...data, status: 'SUBMITTED', submittedAt: new Date(), reviewedAt: null, reviewerId: null, decisionNote: '' } })
      : await this.prisma.guruApplication.create({ data: { userId: cu.id, ...data } });
    return { id: app.id, status: app.status, submittedAt: app.submittedAt };
  }

  @Get('applications/mine')
  async mine(@CurrentUser() cu: AuthUser) {
    const a = await this.prisma.guruApplication.findUnique({ where: { userId: cu.id } });
    if (!a) return { application: null, minPilgrimages: this.cfg.minPilgrimages };
    return { minPilgrimages: this.cfg.minPilgrimages, application: { id: a.id, status: a.status, fullName: a.fullName, location: a.location, deekshaCount: a.deekshaCount, pilgrimageCount: a.pilgrimageCount, firstPilgrimYear: a.firstPilgrimYear, experience: a.experience, referees: a.referees, decisionNote: a.status === 'APPROVED' ? '' : a.decisionNote, submittedAt: a.submittedAt, reviewedAt: a.reviewedAt } };
  }

  // ---------- profile (verified Guruswami) ----------

  @Patch('profile') @Roles('GURUSWAMI')
  async profile(@CurrentUser() cu: AuthUser, @Body() b: ProfileDto) {
    const cur = await this.prisma.guruProfile.findUniqueOrThrow({ where: { userId: cu.id } });
    const data: Record<string, unknown> = { ...b };
    delete data.placeId;
    let lat = cur.lat;
    if (b.placeId) {
      const p = await this.prisma.place.findUnique({ where: { id: b.placeId } });
      if (!p) throw new NotFoundException('Place not found.');
      data.location = p.state ? `${p.name}, ${p.state}` : p.name;
      data.lat = p.lat;
      data.lon = p.lon;
      lat = p.lat;
    }
    // Without a place of their own, the city on their profile places them.
    if (b.appearInNearby && lat == null && !(await this.prisma.user.findUnique({ where: { id: cu.id }, select: { placeId: true } }))?.placeId) throw new BadRequestException('Choose your place first so Swamis can find you nearby.');
    await this.prisma.guruProfile.update({ where: { userId: cu.id }, data });
    return this.guruCard(cu.id);
  }

  private async guruCard(id: string) {
    const g = await this.prisma.guruProfile.findUniqueOrThrow({ where: { userId: id } });
    return { code: g.code, active: g.active, intro: g.intro, location: g.location, showPilgrimages: g.showPilgrimages, showMemberCount: g.showMemberCount, appearInNearby: g.appearInNearby, autoApprove: g.autoApprove, notify: { pooja: g.notifyPooja, niyamam: g.notifyNiyamam, deeksha: g.notifyDeeksha, request: g.notifyRequest } };
  }

  // ---------- associations (Guruswami side) ----------

  /**
   * Pending requests show the Swami's display name and city only. Everything else stays hidden until
   * the Guruswami accepts, and even then only what the Swami chose to share.
   */
  @Get('associations') @Roles('GURUSWAMI')
  async associations(@CurrentUser() cu: AuthUser, @Query('status') status?: string) {
    const st = status === 'PENDING' ? 'PENDING' : status === 'ACTIVE' ? 'ACTIVE' : undefined;
    const rows = await this.prisma.association.findMany({
      where: { guruId: cu.id, status: st ?? { in: ['PENDING', 'ACTIVE'] } },
      orderBy: { createdAt: 'desc' },
      include: { swami: { select: { displayName: true, city: true } } },
    });
    return rows.map((a) => ({
      id: a.id,
      status: a.status,
      requestedAt: a.createdAt,
      swami: { name: a.swami.displayName || 'Swami', city: a.swami.city },
      share: a.status === 'ACTIVE' ? { deeksha: a.shareDeeksha, pooja: a.sharePooja, niyamam: a.shareNiyamam, irumudi: a.shareIrumudi, history: a.shareHistory } : undefined,
    }));
  }

  private async decide(guruId: string, id: string, from: 'PENDING' | 'ACTIVE', to: 'ACTIVE' | 'DECLINED' | 'ENDED') {
    const res = await this.prisma.association.updateMany({
      where: { id, guruId, status: from },
      data: { status: to, decidedAt: new Date(), endedAt: to === 'ENDED' ? new Date() : undefined },
    });
    if (res.count !== 1) throw new NotFoundException('Nothing to update.');
    // The Swami hears the answer to their request. Ending a link later sends nothing.
    if (from === 'PENDING') {
      const a = await this.prisma.association.findUnique({ where: { id }, select: { swamiId: true } });
      if (a) await this.notify.joinAnswered(a.swamiId, guruId, to === 'ACTIVE');
      // A Swami who is now linked follows this Guruswami's Niyamalu, in the Deeksha they keep now too.
      if (a && to === 'ACTIVE') {
        await applyGuruNiyamalu(this.prisma, a.swamiId);
        await tagLinkedGuru(this.prisma, a.swamiId); // and is the Guruswami of their current Deeksha
      }
    }
    // A link the Guruswami ends is no longer the Swami's Deeksha tag.
    if (to === 'ENDED') {
      const a = await this.prisma.association.findUnique({ where: { id }, select: { swamiId: true } });
      if (a) await untagGuru(this.prisma, a.swamiId, guruId);
    }
    return { id, status: to };
  }

  @Post('associations/:id/accept') @Roles('GURUSWAMI') @HttpCode(200)
  accept(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.decide(cu.id, id, 'PENDING', 'ACTIVE');
  }
  @Post('associations/:id/decline') @Roles('GURUSWAMI') @HttpCode(200)
  decline(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.decide(cu.id, id, 'PENDING', 'DECLINED');
  }
  @Post('associations/:id/end') @Roles('GURUSWAMI') @HttpCode(200)
  async end(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const r = await this.decide(cu.id, id, 'ACTIVE', 'ENDED');
    await this.prisma.association.update({ where: { id }, data: { shareDeeksha: false, sharePooja: false, shareNiyamam: false, shareIrumudi: false, shareHistory: false } });
    return r;
  }

  /** What one Swami shares with this Guruswami. Each section appears only if the Swami switched it on. */
  @Get('associations/:id/summary') @Roles('GURUSWAMI')
  async summary(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const a = await this.prisma.association.findFirst({ where: { id, guruId: cu.id, status: 'ACTIVE' }, include: { swami: { select: { id: true, displayName: true, city: true, priorDeekshas: true } } } });
    if (!a) throw new NotFoundException('This is no longer available.');
    const today = todayIST();
    const day = toDate(today);
    const out: Record<string, unknown> = { id: a.id, swami: { name: a.swami.displayName || 'Swami', city: a.swami.city } };
    if (a.shareDeeksha) {
      const d = await this.prisma.deekshaRecord.findFirst({ where: { userId: a.swamiId, status: 'ACTIVE' } });
      out.deeksha = d ? { number: a.swami.priorDeekshas + d.sequence, title: d.title, startDate: fromDate(d.startDate), yatraDate: fromDate(d.yatraDate), dayNumber: Math.max(1, daysBetween(fromDate(d.startDate)!, today) + 1) } : null;
    }
    if (a.sharePooja) out.poojaToday = !!(await this.prisma.poojaDay.findUnique({ where: { userId_day: { userId: a.swamiId, day } } }));
    if (a.shareNiyamam) {
      const n = await this.prisma.niyamamDay.findUnique({ where: { userId_day: { userId: a.swamiId, day } } });
      out.niyamamToday = n ? { done: n.done, total: n.total } : null;
    }
    if (a.shareHistory) {
      const rs = await this.prisma.deekshaRecord.findMany({ where: { userId: a.swamiId, status: 'COMPLETED' }, orderBy: { sequence: 'asc' } });
      out.history = rs.map((r) => ({ number: a.swami.priorDeekshas + r.sequence, title: r.title, startDate: fromDate(r.startDate), endDate: fromDate(r.endDate) }));
    }
    if (a.shareIrumudi) {
      const [total, done] = await Promise.all([
        this.prisma.irumudiItem.count({ where: { guruId: cu.id } }),
        this.prisma.irumudiTick.count({ where: { userId: a.swamiId, item: { guruId: cu.id } } }),
      ]);
      out.irumudi = { done, total };
    }
    return out;
  }

  // ---------- Irumudi checklist ----------

  @Get('irumudi') @Roles('GURUSWAMI')
  async getIrumudi(@CurrentUser() cu: AuthUser) {
    const l = await this.prisma.irumudiList.findUnique({ where: { guruId: cu.id }, include: { items: { orderBy: { position: 'asc' } } } });
    if (!l) return { shared: false, items: [] };
    return { shared: true, note: l.note, updatedAt: l.updatedAt, items: l.items.map((i) => ({ id: i.id, text: i.text })) };
  }

  /** Shares or updates the checklist. Items with unchanged text keep their id so Swamis keep their ticks. */
  @Put('irumudi') @Roles('GURUSWAMI')
  async putIrumudi(@CurrentUser() cu: AuthUser, @Body() b: IrumudiDto) {
    const texts = b.items.map((s) => s.trim()).filter(Boolean);
    if (!texts.length) throw new BadRequestException('Add at least one item.');
    await this.prisma.$transaction(async (tx) => {
      await tx.irumudiList.upsert({ where: { guruId: cu.id }, create: { guruId: cu.id, note: b.note ?? '' }, update: { note: b.note ?? '' } });
      const existing = await tx.irumudiItem.findMany({ where: { guruId: cu.id } });
      const byText = new Map<string, string>();
      for (const e of existing) if (!byText.has(e.text)) byText.set(e.text, e.id);
      const used = new Set<string>();
      const plan = texts.map((text) => {
        const id = byText.get(text);
        if (id && !used.has(id)) {
          used.add(id);
          return { id, text };
        }
        return { id: null, text };
      });
      await tx.irumudiItem.deleteMany({ where: { guruId: cu.id, id: { notIn: [...used] } } });
      for (const [i, p] of plan.entries()) {
        if (p.id) await tx.irumudiItem.update({ where: { id: p.id }, data: { position: i } });
        else await tx.irumudiItem.create({ data: { guruId: cu.id, position: i, text: p.text } });
      }
    });
    return this.getIrumudi(cu);
  }

  @Delete('irumudi') @Roles('GURUSWAMI') @HttpCode(200)
  async withdraw(@CurrentUser() cu: AuthUser) {
    await this.prisma.irumudiList.deleteMany({ where: { guruId: cu.id } });
    return { shared: false };
  }

  // ---------- Niyamalu for linked Swamis ----------

  @Get('niyamalu') @Roles('GURUSWAMI')
  async getNiyamalu(@CurrentUser() cu: AuthUser) {
    const g = await this.prisma.guruProfile.findUniqueOrThrow({ where: { userId: cu.id }, select: { niyamalu: true } });
    return { items: g.niyamalu };
  }

  /**
   * Sets the practices every linked Swami follows. They are added to each new Deeksha, and at once to the Deeksha a
   * linked Swami is keeping now. Practices removed here stay in a Deeksha already running, so no tick is lost.
   */
  @Put('niyamalu') @Roles('GURUSWAMI')
  async setNiyamalu(@CurrentUser() cu: AuthUser, @Body() b: NiyamaluDto) {
    const items = cleanList(b.items);
    await this.prisma.guruProfile.update({ where: { userId: cu.id }, data: { niyamalu: items } });
    const links = await this.prisma.association.findMany({ where: { guruId: cu.id, status: 'ACTIVE' }, select: { swamiId: true } });
    for (const l of links) await applyGuruNiyamalu(this.prisma, l.swamiId);
    return { items };
  }

  // ---------- events ----------

  @Get('events') @Roles('GURUSWAMI')
  async myEvents(@CurrentUser() cu: AuthUser) {
    // Events whose date has passed are not listed anywhere.
    const rows = await this.prisma.communityEvent.findMany({ where: { AND: [{ authorId: cu.id, scope: 'GROUP' }, upcoming()] }, orderBy: eventOrder, take: 50, include: eventInclude });
    return shapeEvents(this.prisma, rows, cu);
  }

  @Post('events') @Roles('GURUSWAMI')
  async addEvent(@CurrentUser() cu: AuthUser, @Body() b: EventDto) {
    // Only upcoming events count: past ones are hidden and cannot be removed from the app.
    if ((await this.prisma.communityEvent.count({ where: { AND: [{ authorId: cu.id, scope: 'GROUP' }, upcoming()] } })) >= 20) throw new BadRequestException('You can keep up to 20 events. Remove an old one first.');
    const e = await this.prisma.communityEvent.create({ data: { authorId: cu.id, scope: 'GROUP', ...(await eventData(this.prisma, b, true)) }, include: eventInclude });
    await this.notify.eventPosted({ authorId: cu.id, scope: 'GROUP', title: e.title, place: e.place, openToAll: e.openToAll });
    return shapeEvent(e);
  }

  /** Changes one of the Guruswami's own events. Every field is replaced, as on the form. */
  @Patch('events/:id') @Roles('GURUSWAMI')
  async editEvent(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: EventDto) {
    const r = await this.prisma.communityEvent.updateMany({ where: { id, authorId: cu.id, scope: 'GROUP' }, data: await eventData(this.prisma, b, true) });
    if (!r.count) throw new NotFoundException('Event not found.');
    return shapeEvent(await this.prisma.communityEvent.findUniqueOrThrow({ where: { id }, include: eventInclude }));
  }

  @Delete('events/:id') @Roles('GURUSWAMI') @HttpCode(200)
  async removeEvent(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const r = await this.prisma.communityEvent.deleteMany({ where: { id, authorId: cu.id, scope: 'GROUP' } });
    if (!r.count) throw new NotFoundException('This is no longer available.');
    return { id };
  }
}
