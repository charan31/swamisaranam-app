import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { NEARBY_KM, distanceKm } from './events';

/** Daily pooja has no notification of its own: Ushahkala and Sandhyakala Pooja are Niyamalu, so NIYAMAM_DONE covers them. */
type Kind = 'NIYAMAM_DONE' | 'DEEKSHA_STARTED';

const SCOPE: Record<Kind, 'shareNiyamam' | 'shareDeeksha'> = {
  NIYAMAM_DONE: 'shareNiyamam',
  DEEKSHA_STARTED: 'shareDeeksha',
};
const TOGGLE: Record<Kind, 'notifyNiyamam' | 'notifyDeeksha'> = {
  NIYAMAM_DONE: 'notifyNiyamam',
  DEEKSHA_STARTED: 'notifyDeeksha',
};

@Injectable()
export class NotifyService {
  constructor(private prisma: PrismaService) {}

  /**
   * Tells each Guruswami about a Swami's action, only when all three hold: the association is ACTIVE,
   * the Swami chose to share that item, and the Guruswami left that notification switched on.
   */
  async toGurus(swamiId: string, kind: Kind, text: (name: string) => string) {
    const swami = await this.prisma.user.findUnique({ where: { id: swamiId }, select: { displayName: true } });
    const name = swami?.displayName?.trim() || 'A Swami';
    const links = await this.prisma.association.findMany({
      where: { swamiId, status: 'ACTIVE', [SCOPE[kind]]: true, guru: { status: 'ACTIVE', guruProfile: { is: { active: true, [TOGGLE[kind]]: true } } } },
      select: { guruId: true },
    });
    if (!links.length) return;
    await this.prisma.notification.createMany({ data: links.map((l) => ({ recipientId: l.guruId, actorId: swamiId, type: kind, text: text(name) })) });
  }

  /** Tells the Guruswami about a request, or about a Swami who joined at once because auto approval is on. */
  async joinRequest(swamiId: string, guruId: string, joined = false) {
    const [swami, gp] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: swamiId }, select: { displayName: true } }),
      this.prisma.guruProfile.findUnique({ where: { userId: guruId }, select: { notifyRequest: true, active: true } }),
    ]);
    if (!gp?.active || !gp.notifyRequest) return;
    await this.prisma.notification.create({ data: { recipientId: guruId, actorId: swamiId, type: 'JOIN_REQUEST', text: `${swami?.displayName?.trim() || 'A Swami'} ${joined ? 'joined you (approved automatically)' : 'asked to join you'}` } });
  }

  /**
   * Tells Swamis about a new event. The text is the event's title; the app adds "New event" in the reader's language.
   * A Guruswami's event goes to the Swamis with an ACTIVE link to them. An event for everyone goes to every active
   * Swami and Guruswami who would see it: within NEARBY_KM of the event's city, or everyone when either has no city.
   */
  async eventPosted(e: { authorId: string; scope: 'ALL' | 'GROUP'; title: string; place: { lat: number; lon: number } | null; openToAll?: boolean }) {
    let ids: string[] = [];
    if (e.scope === 'GROUP') {
      // A Guru Swamy's group is their linked Swamis. A Swami's group is their Guru Swamy and the Swamis linked to them.
      const own = await this.prisma.association.findMany({ where: { swamiId: e.authorId, status: 'ACTIVE' }, select: { guruId: true } });
      const gurus = own.length ? own.map((a) => a.guruId) : [e.authorId];
      const swamis = (await this.prisma.association.findMany({ where: { guruId: { in: gurus }, status: 'ACTIVE' }, select: { swamiId: true } })).map((a) => a.swamiId);
      ids = [...new Set([...(own.length ? gurus : []), ...swamis])].filter((id) => id !== e.authorId);
    }
    // An event for everyone (an administrator's, or a Guru Swamy's open to all) reaches Swamis and Guru Swamys near it.
    if (e.scope === 'ALL' || e.openToAll) {
      const users = await this.prisma.user.findMany({ where: { status: 'ACTIVE', role: { in: ['SWAMI', 'GURUSWAMI'] }, id: { not: e.authorId } }, select: { id: true, place: { select: { lat: true, lon: true } } } });
      ids = [...new Set([...ids, ...users.filter((u) => !e.place || !u.place || distanceKm(u.place, e.place) <= NEARBY_KM).map((u) => u.id)])];
    }
    if (!ids.length) return;
    await this.prisma.notification.createMany({ data: ids.map((recipientId) => ({ recipientId, actorId: e.authorId, type: 'EVENT_POSTED' as const, text: e.title })) });
  }

  /** Tells a Swami the Guruswami answered their request. The text is the Guruswami's name. */
  async joinAnswered(swamiId: string, guruId: string, accepted: boolean) {
    const guru = await this.prisma.user.findUnique({ where: { id: guruId }, select: { displayName: true } });
    await this.prisma.notification.create({ data: { recipientId: swamiId, actorId: guruId, type: accepted ? 'JOIN_ACCEPTED' : 'JOIN_DECLINED', text: guru?.displayName?.trim() || 'Guru Swamy' } });
  }
}
