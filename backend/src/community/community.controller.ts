import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsBoolean, IsIn, IsObject, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { PrismaService } from '../prisma.service';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { NotifyService } from '../common/notify.service';
import { NEARBY_KM, distanceKm, eventInclude, eventOrder, isOwnEvent, pulseFor, shapeEvents, upcoming } from '../common/events';
import { Prisma } from '../generated/prisma/client';

const RADII = [5, 10, 25, 50, 100];

class ShareDto {
  @IsOptional() @IsBoolean() deeksha?: boolean;
  @IsOptional() @IsBoolean() pooja?: boolean;
  @IsOptional() @IsBoolean() niyamam?: boolean;
  @IsOptional() @IsBoolean() irumudi?: boolean;
  @IsOptional() @IsBoolean() history?: boolean;
}
class JoinDto {
  @IsString() @MaxLength(20) code: string;
  @IsOptional() @IsIn(['CODE', 'NEARBY']) via?: 'CODE' | 'NEARBY';
  /** Everything is off unless the Swami switches it on. */
  @IsOptional() @IsObject() @ValidateNested() @Type(() => ShareDto) share?: ShareDto;
}
class TickDto {
  @IsBoolean() done: boolean;
}
class ResponseDto {
  /** true: interested. false: not interested. */
  @IsBoolean() interested: boolean;
}

// Sharing starts on: a client that sends no choices shares everything, and the Swami can switch any item off.
// When the client does send choices, an item it leaves out is off, so an explicit choice is never widened.
const scopeData = (s?: ShareDto) =>
  s ? { shareDeeksha: !!s.deeksha, sharePooja: !!s.pooja, shareNiyamam: !!s.niyamam, shareIrumudi: !!s.irumudi, shareHistory: !!s.history }
    : { shareDeeksha: true, sharePooja: true, shareNiyamam: true, shareIrumudi: true, shareHistory: true };

@Controller()
export class CommunityController {
  constructor(private prisma: PrismaService, private notify: NotifyService) {}

  // ---------- places and Guruswami search ----------

  @Get('places')
  async places(@Query('q') q = '') {
    const s = q.trim();
    if (s.length < 2) return [];
    const rows = await this.prisma.place.findMany({ where: { name: { contains: s, mode: 'insensitive' } }, orderBy: { name: 'asc' }, take: 10 });
    return rows.map((p) => ({ id: p.id, name: p.name, district: p.district, state: p.state }));
  }

  /** The public card for a Guruswami. No phone, no exact location, and nothing about the Swamis who follow them. */
  private async card(g: { userId: string; code: string; intro: string; location: string; showPilgrimages: boolean; showMemberCount: boolean; pilgrimageCount: number; firstPilgrimYear: number | null; autoApprove: boolean; user: { displayName: string } }) {
    const members = g.showMemberCount ? await this.prisma.association.count({ where: { guruId: g.userId, status: 'ACTIVE' } }) : undefined;
    return {
      code: g.code,
      name: g.user.displayName || 'Guruswami',
      location: g.location,
      intro: g.intro,
      pilgrimages: g.showPilgrimages ? g.pilgrimageCount : undefined,
      sinceYear: g.showPilgrimages ? g.firstPilgrimYear ?? undefined : undefined,
      members,
      /** The Swami is told before joining, because what they choose to share applies at once. */
      autoApprove: g.autoApprove,
    };
  }

  @Get('gurus/lookup') @Roles('SWAMI') @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async lookup(@Query('code') code = '') {
    // The same answer for a wrong code, an unknown code and a deactivated Guruswami.
    const g = await this.prisma.guruProfile.findFirst({ where: { code: code.trim().toUpperCase(), active: true, user: { status: 'ACTIVE' } }, include: { user: { select: { displayName: true } } } });
    if (!g) throw new NotFoundException('No Guruswami found for that code.');
    return this.card(g);
  }

  /**
   * Guruswamis near a place from the gazetteer. Only Guruswamis who switched on "Appear in nearby search" are listed.
   * Distance is rounded up to the next 5 km, and a Swami can only search from named places, not from a coordinate.
   */
  @Get('gurus/nearby') @Roles('SWAMI') @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async nearby(@Query('place') place = '', @Query('radiusKm') radiusKm = '25') {
    const km = Number(radiusKm);
    if (!RADII.includes(km)) throw new BadRequestException('Please choose a distance from the list.');
    const q = place.trim();
    if (q.length < 2) throw new BadRequestException('Enter a city or area.');
    const origins = await this.prisma.place.findMany({ where: { name: { contains: q, mode: 'insensitive' } }, orderBy: { name: 'asc' }, take: 20 });
    if (!origins.length) throw new NotFoundException('We could not find that place. Try a nearby city.');
    const o = origins.sort((a, b) => a.name.length - b.name.length)[0];
    const dLat = km / 111;
    const dLon = km / (111 * Math.max(Math.cos((o.lat * Math.PI) / 180), 0.1));
    const gs = await this.prisma.guruProfile.findMany({
      where: { active: true, appearInNearby: true, user: { status: 'ACTIVE' }, lat: { gte: o.lat - dLat, lte: o.lat + dLat }, lon: { gte: o.lon - dLon, lte: o.lon + dLon } },
      include: { user: { select: { displayName: true } } },
    });
    const hits = gs.map((g) => ({ g, d: distanceKm(o, { lat: g.lat!, lon: g.lon! }) })).filter((x) => x.d <= km).sort((a, b) => a.d - b.d);
    const results = [];
    for (const h of hits) results.push({ ...(await this.card(h.g)), withinKm: Math.max(5, Math.ceil(h.d / 5) * 5) });
    return { origin: { name: o.name, state: o.state }, radiusKm: km, results };
  }

  // ---------- Swami's links to Guruswamis ----------

  @Post('associations') @Roles('SWAMI')
  async join(@CurrentUser() cu: AuthUser, @Body() b: JoinDto) {
    const g = await this.prisma.guruProfile.findFirst({ where: { code: b.code.trim().toUpperCase(), active: true, user: { status: 'ACTIVE' } } });
    if (!g) throw new NotFoundException('No Guruswami found for that code.');
    const open = await this.prisma.association.findFirst({ where: { swamiId: cu.id, guruId: g.userId, status: { in: ['PENDING', 'ACTIVE'] } } });
    if (open) throw new ConflictException(open.status === 'ACTIVE' ? 'You are already linked to this Guruswami.' : 'Your request is waiting for the Guruswami.');
    let a;
    try {
      // PENDING until the Guruswami accepts, unless that Guruswami chose to approve requests automatically.
      // Knowing a code never gives access on its own: the Guruswami decided, once, to let requests in.
      a = await this.prisma.association.create({
        data: { swamiId: cu.id, guruId: g.userId, via: b.via ?? 'CODE', status: g.autoApprove ? 'ACTIVE' : 'PENDING', decidedAt: g.autoApprove ? new Date() : null, ...scopeData(b.share) },
      });
    } catch (e: any) {
      if (e?.code === 'P2002') throw new ConflictException('Your request is waiting for the Guruswami.');
      throw e;
    }
    await this.notify.joinRequest(cu.id, g.userId, a.status === 'ACTIVE');
    return { id: a.id, status: a.status };
  }

  @Get('associations') @Roles('SWAMI')
  async mine(@CurrentUser() cu: AuthUser) {
    const rows = await this.prisma.association.findMany({
      where: { swamiId: cu.id, status: { in: ['PENDING', 'ACTIVE'] } },
      orderBy: { createdAt: 'desc' },
      include: { guru: { select: { displayName: true, guruProfile: { select: { code: true, location: true } } } } },
    });
    return rows.map((a) => ({
      id: a.id,
      status: a.status,
      guru: { code: a.guru.guruProfile?.code, name: a.guru.displayName || 'Guruswami', location: a.guru.guruProfile?.location ?? '' },
      share: { deeksha: a.shareDeeksha, pooja: a.sharePooja, niyamam: a.shareNiyamam, irumudi: a.shareIrumudi, history: a.shareHistory },
    }));
  }

  /** The Swami can change what they share at any time. It applies to the next notification and the next view. */
  @Patch('associations/:id/share') @Roles('SWAMI')
  async share(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: ShareDto) {
    const cur = await this.prisma.association.findFirst({ where: { id, swamiId: cu.id, status: { in: ['PENDING', 'ACTIVE'] } } });
    if (!cur) throw new NotFoundException('This is no longer available.');
    const next = {
      shareDeeksha: b.deeksha ?? cur.shareDeeksha,
      sharePooja: b.pooja ?? cur.sharePooja,
      shareNiyamam: b.niyamam ?? cur.shareNiyamam,
      shareIrumudi: b.irumudi ?? cur.shareIrumudi,
      shareHistory: b.history ?? cur.shareHistory,
    };
    await this.prisma.association.update({ where: { id }, data: next });
    return { id, share: { deeksha: next.shareDeeksha, pooja: next.sharePooja, niyamam: next.shareNiyamam, irumudi: next.shareIrumudi, history: next.shareHistory } };
  }

  @Delete('associations/:id') @Roles('SWAMI') @HttpCode(200)
  async leave(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const r = await this.prisma.association.updateMany({
      where: { id, swamiId: cu.id, status: { in: ['PENDING', 'ACTIVE'] } },
      data: { status: 'ENDED', endedAt: new Date(), shareDeeksha: false, sharePooja: false, shareNiyamam: false, shareIrumudi: false, shareHistory: false },
    });
    if (r.count !== 1) throw new NotFoundException('This is no longer available.');
    return { id, status: 'ENDED' };
  }

  /**
   * Upcoming events, soonest first. Everyone sees events an administrator posted. A Swami also sees events from
   * the Guruswamis they have an ACTIVE link with (a pending request shows nothing), and a Guruswami sees their own.
   * Events from a deactivated Guruswami are not shown.
   *
   * Near the viewer: when the viewer picked a city and an event for everyone has a place, it is listed only within
   * NEARBY_KM of that city, with its distance. Events with no place, and the viewer's Guruswami's events, are always
   * listed. A viewer with no city sees every event.
   */
  @Get('community/events')
  async events(@CurrentUser() cu: AuthUser, @Query('limit') limit?: string) {
    const take = Math.min(Math.max(parseInt(limit ?? '50', 10) || 50, 1), 50);
    const [rows, me] = await Promise.all([
      this.prisma.communityEvent.findMany({ where: await this.visibleUpcoming(cu), orderBy: eventOrder, take: 200, include: eventInclude }),
      this.prisma.user.findUnique({ where: { id: cu.id }, select: { place: true } }),
    ]);
    const home = me?.place;
    const km = new Map<string, number>();
    const near = rows.filter((e) => {
      if (!home || !e.place) return true;
      const d = distanceKm(home, e.place);
      km.set(e.id, d);
      return e.scope === 'GROUP' || d <= NEARBY_KM;
    });
    return shapeEvents(this.prisma, near.slice(0, take), cu, km);
  }

  /** The upcoming events this person may see: everyone's, plus their Guruswami's (or, for a Guruswami, their own). */
  private async visibleUpcoming(cu: AuthUser): Promise<Prisma.CommunityEventWhereInput> {
    let gurus: string[] = [];
    if (cu.role === 'SWAMI') gurus = (await this.prisma.association.findMany({ where: { swamiId: cu.id, status: 'ACTIVE' }, select: { guruId: true } })).map((l) => l.guruId);
    else if (cu.role === 'GURUSWAMI') gurus = [cu.id];
    return {
      AND: [upcoming(), { OR: [{ scope: 'ALL' }, { scope: 'GROUP', authorId: { in: gurus }, author: { status: 'ACTIVE', guruProfile: { is: { active: true } } } }] }],
    };
  }

  private async pulseOne(id: string, viewerId: string) {
    return { id, ...(await pulseFor(this.prisma, [id], viewerId)).get(id)! };
  }

  /**
   * Interested or not interested. Anyone who can see an upcoming event can answer, except whoever posted it.
   * One answer per person is kept so the count cannot be pushed up by tapping again and the person can change or
   * clear it. Nobody is shown who answered what: lists carry counts only.
   */
  @Put('community/events/:id/response')
  async respond(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: ResponseDto) {
    const e = await this.prisma.communityEvent.findFirst({ where: { AND: [{ id }, await this.visibleUpcoming(cu)] } });
    if (!e) throw new NotFoundException('This is no longer available.');
    if (isOwnEvent(e, cu)) throw new BadRequestException('You posted this event.');
    await this.prisma.eventResponse.upsert({ where: { eventId_userId: { eventId: id, userId: cu.id } }, create: { eventId: id, userId: cu.id, interested: b.interested }, update: { interested: b.interested } });
    return this.pulseOne(id, cu.id);
  }

  /** Clears the answer. */
  @Delete('community/events/:id/response') @HttpCode(200)
  async unrespond(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.prisma.eventResponse.deleteMany({ where: { eventId: id, userId: cu.id } });
    return this.pulseOne(id, cu.id);
  }

  // ---------- Irumudi checklists shared into Community ----------

  /** Checklists from Guruswamis the Swami is linked to. A pending request or an ended link shows nothing. */
  @Get('community/irumudi') @Roles('SWAMI')
  async irumudi(@CurrentUser() cu: AuthUser) {
    const links = await this.prisma.association.findMany({ where: { swamiId: cu.id, status: 'ACTIVE' }, select: { guruId: true } });
    if (!links.length) return [];
    const lists = await this.prisma.irumudiList.findMany({
      where: { guruId: { in: links.map((l) => l.guruId) } },
      include: { items: { orderBy: { position: 'asc' }, include: { ticks: { where: { userId: cu.id }, select: { userId: true } } } }, guru: { select: { displayName: true, guruProfile: { select: { code: true } } } } },
    });
    return lists.map((l) => ({
      guru: { code: l.guru.guruProfile?.code, name: l.guru.displayName || 'Guruswami' },
      note: l.note,
      updatedAt: l.updatedAt,
      items: l.items.map((i) => ({ id: i.id, text: i.text, done: i.ticks.length > 0 })),
    }));
  }

  @Put('community/irumudi/items/:itemId/tick') @Roles('SWAMI')
  async tick(@CurrentUser() cu: AuthUser, @Param('itemId', ParseUUIDPipe) itemId: string, @Body() b: TickDto) {
    const item = await this.prisma.irumudiItem.findUnique({ where: { id: itemId } });
    const link = item && (await this.prisma.association.findFirst({ where: { swamiId: cu.id, guruId: item.guruId, status: 'ACTIVE' } }));
    if (!item || !link) throw new ForbiddenException('You can tick items only on a checklist from your own Guruswami.');
    if (b.done) await this.prisma.irumudiTick.createMany({ data: [{ userId: cu.id, itemId }], skipDuplicates: true });
    else await this.prisma.irumudiTick.deleteMany({ where: { userId: cu.id, itemId } });
    return { id: itemId, done: b.done };
  }
}
