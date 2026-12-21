/**
 * Seeds reference data.
 *   npm run db:seed                 places only (safe for production)
 *   SEED_DEMO=true npm run db:seed  also sample content and festival dates for development
 *
 * Sample content is marked so it cannot be mistaken for reviewed text: the reviewer name says so and each
 * source starts with "SAMPLE:". None of it has been reviewed by a religious reviewer.
 */
import 'dotenv/config';
import { readFileSync } from 'fs';
import { join } from 'path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

const TELANGANA = ['Hyderabad', 'Secunderabad', 'Warangal', 'Karimnagar', 'Khammam', 'Nizamabad'];
const d = (s: string | null) => (s ? new Date(s + 'T00:00:00.000Z') : null);

export async function seed(prisma: PrismaClient, demo: boolean) {
  const places: { name: string; lat: number; lon: number }[] = JSON.parse(readFileSync(join(__dirname, 'places.json'), 'utf8'));
  for (const p of places) {
    const state = TELANGANA.some((t) => p.name.includes(t)) ? 'Telangana' : 'Andhra Pradesh';
    await prisma.place.upsert({ where: { name_state: { name: p.name, state } }, create: { ...p, state }, update: { lat: p.lat, lon: p.lon } });
  }
  if (!demo) return;

  // Sample calendar dates. The real calendar is entered by an administrator and still needs a reviewer.
  const calendar = [
    ['2026-12-26', 'Mandala Pooja', 'మండల పూజ'],
    ['2027-01-14', 'Makara Sankranti and Makaravilakku', 'మకర సంక్రాంతి మరియు మకరవిళక్కు'],
    ['2027-02-12', 'Monthly pooja', 'మాస పూజ'],
  ] as const;
  for (const [day, name, nameTe] of calendar) {
    await prisma.festival.upsert({ where: { day: d(day)! }, create: { day: d(day)!, name, nameTe }, update: { name, nameTe } });
  }
  if ((await prisma.contentItem.count()) > 0) return;
  const items: any[] = JSON.parse(readFileSync(join(__dirname, 'demo-content.json'), 'utf8'));
  for (const c of items) {
    const approved = c.protoStatus === 'APPROVED';
    await prisma.contentItem.create({
      data: {
        category: c.category, status: c.protoStatus, titleTe: c.titleTe, titleEn: c.titleEn, textTe: c.textTe, textEn: c.textEn,
        transliteration: c.transliteration, meaningTe: c.meaningTe, audioRef: c.audioRef, source: 'SAMPLE: ' + c.source,
        reviewerName: approved ? 'SAMPLE DATA - NOT REVIEWED' : '', reviewedAt: approved ? new Date() : null,
        publishFrom: d(c.publishFrom)!, expireOn: d(c.expireOn), festival: c.festival, onDate: d(c.onDate),
      },
    });
  }
}

if (require.main === module) {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  seed(prisma, process.env.SEED_DEMO === 'true')
    .then(() => console.log('Seed done'))
    .finally(() => prisma.$disconnect());
}
