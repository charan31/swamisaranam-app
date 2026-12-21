import { randomInt } from 'node:crypto';
import type { PrismaService } from '../prisma.service';

/**
 * A Guruswami's code is "AYY-" and a four-digit number, such as AYY-4821, so it is easy to remember and to say.
 * The number runs from 1000 to 9999 (never a leading 0), which allows 9,000 Guruswamis.
 */
export const GURU_CODE = /^AYY-[1-9]\d{3}$/;

/**
 * Reads a code as a Swami may type it: "AYY-4821", "ayy 4821", "AYY4821" or just "4821" all mean AYY-4821.
 * Anything else is returned upper-cased and trimmed, and simply matches no Guruswami.
 */
export function normaliseGuruCode(input: string) {
  const s = input.trim().toUpperCase();
  const m = /^(?:AYY)?[\s-]*(\d{4})$/.exec(s);
  return m ? `AYY-${m[1]}` : s;
}

/** A code no Guruswami has yet, picked at random from the free numbers. */
export async function freeGuruCode(prisma: PrismaService) {
  const taken = new Set((await prisma.guruProfile.findMany({ select: { code: true } })).map((g) => g.code));
  const free: string[] = [];
  for (let n = 1000; n <= 9999; n++) if (!taken.has(`AYY-${n}`)) free.push(`AYY-${n}`);
  if (!free.length) throw new Error('Every Guru Swamy code is in use.');
  return free[randomInt(free.length)];
}
