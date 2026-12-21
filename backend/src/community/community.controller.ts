import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsBoolean, IsIn, IsObject, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { PrismaService } from '../prisma.service';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { NotifyService } from '../common/notify.service';
import { normaliseGuruCode } from '../common/guru-code';
import { applyGuruNiyamalu, guruNiyamaluFor } from '../common/guru-niyamalu';
import { endOtherLinks, tagLinkedGuru, untagGuru } from '../common/guru-link';
import { EventDto, NEARBY_KM, distanceKm, eventData, eventInclude, eventOrder, isOwnEvent, pulseFor, shapeEvent, shapeEvents, upcoming } from '../common/events';
import { Prisma } from '../generated/prisma/client';

const RADII = [5, 10, 25, 50, 100];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
      name: g.user.displayName || 'Guru Swamy',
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
    const g = await this.prisma.guruProfile.findFirst({ where: { code: normaliseGuruCode(code), active: true, user: { status: 'ACTIVE' } }, include: { user: { select: { displayName: true } } } });
    if (!g) throw new NotFoundException('No Guru Swamy found for that code.');
    return this.card(g);
  }

  /**
   * Guruswamis near a place. The place is a stored place id (a city the Swami picked, or their own profile city), or
   * else a name matched against stored places. Only Guruswamis who appear in nearby search are listed. A Guruswami
   * is placed by the place set in their Guruswami settings, or else by the city on their profile. Distance is
   * rounded up to the next 5 km, and a Swami can only search from named places, not from a coordinate.
   */
  @Get('gurus/nearby') @Roles('SWAMI') @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async nearby(@Query('place') place = '', @Query('placeId') placeId = '', @Query('radiusKm') radiusKm = '25') {
    const km = Number(radiusKm);
    if (!RADII.includes(km)) throw new BadRequestException('Please choose a distance from the list.');
    let o: { name: string; state: string | null; lat: number; lon: number } | null;
    if (placeId) {
      if (!UUID.test(placeId)) throw new BadRequestException('Choose a city from the list.');
      o = await this.prisma.place.findUnique({ where: { id: placeId } });
    } else {
      const q = place.trim();
      if (q.length < 2) throw new BadRequestException('Enter a city or area.');
      const origins = await this.prisma.place.findMany({ where: { name: { contains: q, mode: 'insensitive' } }, orderBy: { name: 'asc' }, take: 20 });
      o = origins.sort((a, b) => a.name.length - b.name.length)[0] ?? null;
    }
    if (!o) throw new NotFoundException('We could not find that place. Pick a city from the suggestions.');
    const lat = { gte: o.lat - km / 111, lte: o.lat + km / 111 };
    const dLon = km / (111 * Math.max(Math.cos((o.lat * Math.PI) / 180), 0.1));
    const lon = { gte: o.lon - dLon, lte: o.lon + dLon };
    const gs = await this.prisma.guruProfile.findMany({
      where: { active: true, appearInNearby: true, user: { status: 'ACTIVE' }, OR: [{ lat, lon }, { lat: null, user: { place: { is: { lat, lon } } } }] },
      include: { user: { select: { displayName: true, place: { select: { lat: true, lon: true } } } } },
    });
    const at = (g: (typeof gs)[number]) => (g.lat != null && g.lon != null ? { lat: g.lat, lon: g.lon } : g.user.place);
    const hits = gs.flatMap((g) => { const p = at(g); return p ? [{ g, d: distanceKm(o, p) }] : []; }).filter((x) => x.d <= km).sort((a, b) => a.d - b.d);
    const results = [];
    for (const h of hits) results.push({ ...(await this.card(h.g)), withinKm: Math.max(5, Math.ceil(h.d / 5) * 5) });
    return { origin: { name: o.name, state: o.state }, radiusKm: km, results };
  }

  // ---------- Swami's links to Guruswamis ----------

  @Post('associations') @Roles('SWAMI')
  async join(@CurrentUser() cu: AuthUser, @Body() b: JoinDto) {
    const g = await this.prisma.guruProfile.findFirst({ where: { code: normaliseGuruCode(b.code), active: true, user: { status: 'ACTIVE' } } });
    if (!g) throw new NotFoundException('No Guru Swamy found for that code.');
    const open = await this.prisma.association.findFirst({ where: { swamiId: cu.id, guruId: g.userId, status: { in: ['PENDING', 'ACTIVE'] } } });
    if (open) throw new ConflictException(open.status === 'ACTIVE' ? 'You are already linked to this Guru Swamy.' : 'Your request is waiting for the Guru Swamy.');
    // A Swami has one Guruswami: joining another ends the earlier link (and its Deeksha tag).
    await endOtherLinks(this.prisma, cu.id, g.userId);
    let a;
    try {
      // PENDING until the Guruswami accepts, unless that Guruswami chose to approve requests automatically.
      // Knowing a code never gives access on its own: the Guruswami decided, once, to let requests in.
      a = await this.prisma.association.create({
        data: { swamiId: cu.id, guruId: g.userId, via: b.via ?? 'CODE', status: g.autoApprove ? 'ACTIVE' : 'PENDING', decidedAt: g.autoApprove ? new Date() : null, ...scopeData(b.share) },
      });
    } catch (e: any) {
      if (e?.code === 'P2002') throw new ConflictException('Your request is waiting for the Guru Swamy.');
      throw e;
    }
    await this.notify.joinRequest(cu.id, g.userId, a.status === 'ACTIVE');
    if (a.status === 'ACTIVE') {
      await applyGuruNiyamalu(this.prisma, cu.id);
      await tagLinkedGuru(this.prisma, cu.id); // the same Guruswami on the current Deeksha
    }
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
      guru: { code: a.guru.guruProfile?.code, name: a.guru.displayName || 'Guru Swamy', location: a.guru.guruProfile?.location ?? '' },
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
    const cur = await this.prisma.association.findFirst({ where: { id, swamiId: cu.id }, select: { guruId: true } });
    const r = await this.prisma.association.updateMany({
      where: { id, swamiId: cu.id, status: { in: ['PENDING', 'ACTIVE'] } },
      data: { status: 'ENDED', endedAt: new Date(), shareDeeksha: false, sharePooja: false, shareNiyamam: false, shareIrumudi: false, shareHistory: false },
    });
    if (r.count !== 1) throw new NotFoundException('This is no longer available.');
    await untagGuru(this.prisma, cu.id, cur!.guruId); // no longer the Guruswami of the current Deeksha either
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
    const { gurus, swamis } = await this.myGroup(cu);
    const mine = new Set([...gurus, ...swamis]);
    const km = new Map<string, number>();
    const near = rows.filter((e) => {
      if (!home || !e.place) return true;
      const d = distanceKm(home, e.place);
      km.set(e.id, d);
      // Events from the viewer's own group (their Guru Swamy, fellow Swamis) always show; everyone else's only nearby.
      return (e.scope === 'GROUP' && mine.has(e.authorId)) || d <= NEARBY_KM;
    });
    return shapeEvents(this.prisma, near.slice(0, take), cu, km);
  }

  /** The Guru Swamys whose group events this person sees: their linked ones (a Guru Swamy: themselves). */
  private async myGurus(cu: AuthUser): Promise<string[]> {
    if (cu.role === 'SWAMI') return (await this.prisma.association.findMany({ where: { swamiId: cu.id, status: 'ACTIVE' }, select: { guruId: true } })).map((l) => l.guruId);
    return cu.role === 'GURUSWAMI' ? [cu.id] : [];
  }

  /** This person's group: their Guru Swamys (a Guru Swamy: themselves) and the Swamis linked to them. */
  private async myGroup(cu: AuthUser) {
    const gurus = await this.myGurus(cu);
    const swamis = gurus.length ? (await this.prisma.association.findMany({ where: { guruId: { in: gurus }, status: 'ACTIVE' }, select: { swamiId: true } })).map((a) => a.swamiId) : [];
    return { gurus, swamis };
  }

  /**
   * The upcoming events this person may see: everyone's, their Guru Swamy's (for a Guru Swamy, their own), those
   * posted by Swamis in the same group, and events open to all. How near an event must be is decided in events().
   */
  private async visibleUpcoming(cu: AuthUser): Promise<Prisma.CommunityEventWhereInput> {
    const { gurus, swamis } = await this.myGroup(cu);
    const guru = { status: 'ACTIVE' as const, guruProfile: { is: { active: true } } };
    const swami = { status: 'ACTIVE' as const, role: 'SWAMI' as const };
    // A Swami's event for their group needs the poster still linked to one of this person's Guru Swamys.
    const fellow = { ...swami, swamiLinks: { some: { guruId: { in: gurus }, status: 'ACTIVE' as const } } };
    return {
      AND: [
        upcoming(),
        {
          OR: [
            { scope: 'ALL' },
            { scope: 'GROUP', authorId: { in: gurus }, author: guru },
            { scope: 'GROUP', authorId: { in: [...swamis, cu.id] }, author: cu.role === 'SWAMI' && !gurus.length ? swami : fellow },
            { scope: 'GROUP', openToAll: true, author: { OR: [guru, swami] } },
          ],
        },
      ],
    };
  }

  // ---------- a Swami's own events ----------

  /** The Swami's own upcoming events. */
  @Get('community/my-events') @Roles('SWAMI')
  async mySwamiEvents(@CurrentUser() cu: AuthUser) {
    const rows = await this.prisma.communityEvent.findMany({ where: { AND: [{ authorId: cu.id, scope: 'GROUP' }, upcoming()] }, orderBy: eventOrder, take: 50, include: eventInclude });
    return shapeEvents(this.prisma, rows, cu);
  }

  /**
   * A Swami posts an event, with the same fields as a Guru Swamy's. It goes to their Guru Swamy's group (the Guru
   * Swamy and the Swamis linked to them), or to everyone nearby. A Swami with no Guru Swamy can only post for
   * everyone nearby.
   */
  @Post('community/my-events') @Roles('SWAMI')
  async addSwamiEvent(@CurrentUser() cu: AuthUser, @Body() b: EventDto) {
    if ((await this.prisma.communityEvent.count({ where: { AND: [{ authorId: cu.id, scope: 'GROUP' }, upcoming()] } })) >= 20) throw new BadRequestException('You can keep up to 20 events. Remove an old one first.');
    const data = await eventData(this.prisma, b, true);
    await this.needGroupUnlessOpen(cu, data.openToAll);
    const e = await this.prisma.communityEvent.create({ data: { authorId: cu.id, scope: 'GROUP', ...data }, include: eventInclude });
    await this.notify.eventPosted({ authorId: cu.id, scope: 'GROUP', title: e.title, place: e.place, openToAll: e.openToAll });
    return shapeEvent(e);
  }

  /** Changes one of the Swami's own events. Every field is replaced, as on the form. */
  @Patch('community/my-events/:id') @Roles('SWAMI')
  async editSwamiEvent(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: EventDto) {
    const data = await eventData(this.prisma, b, true);
    await this.needGroupUnlessOpen(cu, data.openToAll);
    const r = await this.prisma.communityEvent.updateMany({ where: { id, authorId: cu.id, scope: 'GROUP' }, data });
    if (!r.count) throw new NotFoundException('Event not found.');
    return shapeEvent(await this.prisma.communityEvent.findUniqueOrThrow({ where: { id }, include: eventInclude }));
  }

  @Delete('community/my-events/:id') @Roles('SWAMI') @HttpCode(200)
  async removeSwamiEvent(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const r = await this.prisma.communityEvent.deleteMany({ where: { id, authorId: cu.id, scope: 'GROUP' } });
    if (!r.count) throw new NotFoundException('Event not found.');
    return { id };
  }

  /** An event only for the Swami's group needs a Guru Swamy to make that group. */
  private async needGroupUnlessOpen(cu: AuthUser, openToAll: boolean) {
    if (openToAll) return;
    if (!(await this.prisma.association.count({ where: { swamiId: cu.id, status: 'ACTIVE' } })))
      throw new BadRequestException('Join a Guru Swamy to post for their group, or show the event to everyone nearby.');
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
    // Coming to an event with a limit needs a free place. Someone already coming keeps their place.
    if (b.interested && e.capacity != null) {
      const coming = await this.prisma.eventResponse.count({ where: { eventId: id, interested: true, userId: { not: cu.id } } });
      if (coming >= e.capacity) throw new ConflictException('This event is full.');
    }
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
  /** The Niyamalu set by the Swami's Guruswamis, with each Guruswami's name, for the Start Deeksha screen. */
  @Get('community/guru-niyamalu') @Roles('SWAMI')
  guruNiyamalu(@CurrentUser() cu: AuthUser) {
    return guruNiyamaluFor(this.prisma, cu.id);
  }

  @Get('community/irumudi') @Roles('SWAMI')
  async irumudi(@CurrentUser() cu: AuthUser) {
    const links = await this.prisma.association.findMany({ where: { swamiId: cu.id, status: 'ACTIVE' }, select: { guruId: true } });
    if (!links.length) return [];
    const lists = await this.prisma.irumudiList.findMany({
      where: { guruId: { in: links.map((l) => l.guruId) } },
      include: { items: { orderBy: { position: 'asc' }, include: { ticks: { where: { userId: cu.id }, select: { userId: true } } } }, guru: { select: { displayName: true, guruProfile: { select: { code: true } } } } },
    });
    return lists.map((l) => ({
      guru: { code: l.guru.guruProfile?.code, name: l.guru.displayName || 'Guru Swamy' },
      note: l.note,
      updatedAt: l.updatedAt,
      items: l.items.map((i) => ({ id: i.id, text: i.text, done: i.ticks.length > 0 })),
    }));
  }

  @Put('community/irumudi/items/:itemId/tick') @Roles('SWAMI')
  async tick(@CurrentUser() cu: AuthUser, @Param('itemId', ParseUUIDPipe) itemId: string, @Body() b: TickDto) {
    const item = await this.prisma.irumudiItem.findUnique({ where: { id: itemId } });
    const link = item && (await this.prisma.association.findFirst({ where: { swamiId: cu.id, guruId: item.guruId, status: 'ACTIVE' } }));
    if (!item || !link) throw new ForbiddenException('You can tick items only on a checklist from your own Guru Swamy.');
    if (b.done) await this.prisma.irumudiTick.createMany({ data: [{ userId: cu.id, itemId }], skipDuplicates: true });
    else await this.prisma.irumudiTick.deleteMany({ where: { userId: cu.id, itemId } });
    return { id: itemId, done: b.done };
  }
}
