import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsISO8601, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { CommunityEvent, EventCategory, EventMeal, Place, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma.service';
import { AuthUser } from './auth';
import { todayIST } from './dates';

export const EVENT_CATEGORIES: EventCategory[] = ['PADI_POOJA', 'BHAJAN', 'SPECIAL_POOJA'];
export const EVENT_MEALS: EventMeal[] = ['BIKSHA', 'ALPAHARAM'];

/** What an administrator or a Guruswami sends to post an event. */
export class EventDto {
  @IsString() @MinLength(2) @MaxLength(80) title: string;
  /** Start as an ISO 8601 time with an offset, for example 2026-12-19T18:00:00+05:30. Leave out while the date is to be confirmed. */
  @IsOptional() @IsISO8601({ strict: true }) startsAt?: string;
  /** True when only the date is known. */
  @IsOptional() @IsBoolean() allDay?: boolean;
  /** Free-text time. Kept for older clients; startsAt is preferred. */
  @IsOptional() @IsString() @MaxLength(60) when?: string;
  /** The address or venue. */
  @IsOptional() @IsString() @MaxLength(200) venue?: string;
  /** The city or area, from /v1/places/cities. Leave out or send null for an event with no place. */
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() placeId?: string | null;
  /** Needed on a Guru Swamy's event. */
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsIn(EVENT_CATEGORIES) category?: EventCategory | null;
  /** The most Swamis who can come. Null or left out: open to everyone. */
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) @Max(1000) capacity?: number | null;
  @IsOptional() @IsString() @MaxLength(80) hostName?: string;
  @IsOptional() @IsString() @Matches(/^$|^\+?[0-9][0-9 -]{5,18}$/, { message: 'Enter a valid contact number.' }) hostPhone?: string;
  @IsOptional() @IsString() @MaxLength(300) mapsUrl?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(2) @IsIn(EVENT_MEALS, { each: true }) meals?: EventMeal[];
  @IsOptional() @IsString() @MaxLength(500) details?: string;
  /** A Guru Swamy's event for everyone near it, not only their linked Swamis. Needs a city. */
  @IsOptional() @IsBoolean() openToAll?: boolean;
}

/** Google Maps links only, over https: the full site and the share links the Maps app makes. */
const MAPS_HOSTS = ['maps.google.com', 'www.google.com', 'google.com', 'maps.app.goo.gl', 'goo.gl', 'www.google.co.in', 'google.co.in'];
export function cleanMapsUrl(raw: string | undefined): string {
  const s = (raw ?? '').trim();
  if (!s) return '';
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    throw new BadRequestException('Paste a Google Maps link.');
  }
  const ok = u.protocol === 'https:' && MAPS_HOSTS.includes(u.hostname) && (u.hostname.includes('maps') || u.pathname.startsWith('/maps'));
  if (!ok) throw new BadRequestException('Paste a Google Maps link.');
  return u.toString();
}

/** Events further than this from a Swami's city are not listed for them. Events with no place are always listed. */
export const NEARBY_KM = 100;

/** Midnight today in India. Events from today stay listed for the whole day. */
export const startOfTodayIST = () => new Date(todayIST() + 'T00:00:00+05:30');

/**
 * The stored fields for a new or edited event. Checks the date and that the place exists. A Guru Swamy's or a
 * Swami's event (`guru`: the full form) needs a category, and one open to everyone needs a city, as that is how
 * Swamis nearby find it.
 */
export async function eventData(prisma: PrismaService, b: EventDto, guru = false) {
  const startsAt = b.startsAt ? new Date(b.startsAt) : null;
  if (startsAt && startsAt < startOfTodayIST()) throw new BadRequestException('Pick a date from today onwards.');
  const placeId = b.placeId ?? null;
  if (placeId && !(await prisma.place.findUnique({ where: { id: placeId }, select: { id: true } }))) throw new NotFoundException('We could not find that city. Search again.');
  if (guru && !b.category) throw new BadRequestException('Choose a category for the event.');
  const openToAll = guru && !!b.openToAll;
  if (openToAll && !placeId) throw new BadRequestException('Pick the city, so Swamis nearby can find the event.');
  return {
    title: b.title.trim(),
    startsAt,
    allDay: !!startsAt && !!b.allDay,
    whenText: b.when?.trim() ?? '',
    venue: b.venue?.trim() ?? '',
    placeId,
    category: b.category ?? null,
    capacity: b.capacity ?? null,
    hostName: b.hostName?.trim() ?? '',
    hostPhone: b.hostPhone?.trim() ?? '',
    mapsUrl: cleanMapsUrl(b.mapsUrl),
    meals: [...new Set(b.meals ?? [])],
    details: b.details?.trim() ?? '',
    openToAll,
  };
}

/** Great-circle distance in kilometres. */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export const upcoming = (): Prisma.CommunityEventWhereInput => ({ OR: [{ startsAt: null }, { startsAt: { gte: startOfTodayIST() } }] });

/** Soonest first. Events still waiting for a date come after the dated ones, newest of them first. */
export const eventOrder: Prisma.CommunityEventOrderByWithRelationInput[] = [{ startsAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }];

type EventRow = CommunityEvent & { author?: { displayName: string; role?: string }; place?: Place | null };

/** Include with every event query, so the city comes back with it. */
export const eventInclude = { author: { select: { displayName: true, role: true } }, place: true } as const;

export const shapeEvent = (e: EventRow, km?: number | null) => ({
  id: e.id,
  title: e.title,
  startsAt: e.startsAt ? e.startsAt.toISOString() : null,
  allDay: e.allDay,
  when: e.whenText,
  venue: e.venue,
  place: e.place ? { id: e.place.id, name: e.place.name, state: e.place.state } : null,
  /** From the viewer's city, rounded up to the next 5 km. Only when both have a place. */
  distanceKm: km == null ? null : Math.max(5, Math.ceil(km / 5) * 5),
  /** Who posted it: an administrator (for everyone), a Guru Swamy, or a Swami. */
  by: e.scope === 'ALL' ? ('ADMIN' as const) : e.author?.role === 'SWAMI' ? ('SWAMI' as const) : ('GURU' as const),
  /** The poster's name, for a Guru Swamy's or a Swami's event. */
  guru: e.scope === 'GROUP' ? e.author?.displayName || (e.author?.role === 'SWAMI' ? 'Swami' : 'Guru Swamy') : null,
  category: e.category,
  /** null: open, everyone can come. */
  capacity: e.capacity,
  hostName: e.hostName,
  hostPhone: e.hostPhone,
  mapsUrl: e.mapsUrl,
  meals: e.meals,
  details: e.details,
  openToAll: e.openToAll,
});

/** Whoever posted the event: the Guru Swamy or Swami for their own events, any administrator for events for everyone. */
export const isOwnEvent = (e: Pick<CommunityEvent, 'scope' | 'authorId'>, viewer: AuthUser) => (e.scope === 'ALL' ? viewer.role === 'ADMIN' : e.authorId === viewer.id);

export type MyResponse = 'INTERESTED' | 'NOT_INTERESTED' | null;

/** Interest counts and the viewer's own answer, for many events at once. */
export async function pulseFor(prisma: PrismaService, ids: string[], viewerId: string) {
  const out = new Map<string, { interested: number; notInterested: number; myResponse: MyResponse }>();
  for (const id of ids) out.set(id, { interested: 0, notInterested: 0, myResponse: null });
  if (!ids.length) return out;
  const [counts, mine] = await Promise.all([
    prisma.eventResponse.groupBy({ by: ['eventId', 'interested'], where: { eventId: { in: ids } }, _count: { _all: true } }),
    prisma.eventResponse.findMany({ where: { eventId: { in: ids }, userId: viewerId }, select: { eventId: true, interested: true } }),
  ]);
  for (const c of counts) {
    const p = out.get(c.eventId)!;
    if (c.interested) p.interested = c._count._all;
    else p.notInterested = c._count._all;
  }
  for (const m of mine) out.get(m.eventId)!.myResponse = m.interested ? 'INTERESTED' : 'NOT_INTERESTED';
  return out;
}

/** Events as the viewer sees them: the event, its counts, their own answer, and whether they posted it. */
export async function shapeEvents(prisma: PrismaService, rows: EventRow[], viewer: AuthUser, km?: Map<string, number>) {
  const pulse = await pulseFor(prisma, rows.map((r) => r.id), viewer.id);
  return rows.map((e) => ({ ...shapeEvent(e, km?.get(e.id)), ...pulse.get(e.id)!, own: isOwnEvent(e, viewer) }));
}
