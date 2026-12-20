import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

type Kind = 'POOJA_DONE' | 'NIYAMAM_DONE' | 'DEEKSHA_STARTED';

const SCOPE: Record<Kind, 'sharePooja' | 'shareNiyamam' | 'shareDeeksha'> = {
  POOJA_DONE: 'sharePooja',
  NIYAMAM_DONE: 'shareNiyamam',
  DEEKSHA_STARTED: 'shareDeeksha',
};
const TOGGLE: Record<Kind, 'notifyPooja' | 'notifyNiyamam' | 'notifyDeeksha'> = {
  POOJA_DONE: 'notifyPooja',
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
}
