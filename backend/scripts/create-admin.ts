/**
 * Creates or promotes an administrator. This is the only way to make an ADMIN. It runs on the server,
 * never through the API:  npm run admin:create -- +919876543210 "Name"
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { normalisePhone } from '../src/auth/auth.service';

async function main() {
  const [rawPhone, name = 'Administrator'] = process.argv.slice(2);
  if (!rawPhone) throw new Error('Usage: npm run admin:create -- <phone> [name]');
  const phone = normalisePhone(rawPhone);
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  const u = await prisma.user.upsert({ where: { phone }, create: { phone, role: 'ADMIN', displayName: name }, update: { role: 'ADMIN' } });
  await prisma.auditLog.create({ data: { action: 'ADMIN_CREATE_CLI', targetType: 'User', targetId: u.id } });
  console.log(`Admin ready: ${phone}`);
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e.message); process.exit(1); });
