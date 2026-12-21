import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma.service';
import { configureApp } from '../src/setup';
import { seed } from '../prisma/seed';

export async function boot() {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = mod.createNestApplication();
  configureApp(app);
  await app.init();
  const prisma = app.get(PrismaService);
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "User","OtpChallenge","Place","ContentItem","Festival","AuditLog" RESTART IDENTITY CASCADE`);
  return { app, prisma, http: () => request(app.getHttpServer()) };
}

export type Ctx = Awaited<ReturnType<typeof boot>>;

export interface Who { token: string; refresh: string; id: string; phone: string }

export async function login(c: Ctx, phone: string, name = ''): Promise<Who> {
  const r = await c.http().post('/v1/auth/otp/request').send({ phone }).expect(200);
  const v = await c.http().post('/v1/auth/otp/verify').send({ phone, code: r.body.devCode }).expect(200);
  const me = await c.http().get('/v1/me').set('Authorization', 'Bearer ' + v.body.accessToken).expect(200);
  if (name) await c.http().patch('/v1/me').set('Authorization', 'Bearer ' + v.body.accessToken).send({ displayName: name, city: 'Guntur' }).expect(200);
  return { token: v.body.accessToken, refresh: v.body.refreshToken, id: me.body.id, phone: me.body.phone };
}

export const auth = (w: Who) => ({ Authorization: 'Bearer ' + w.token });

/** Same effect as `npm run admin:create`. There is no API for this. */
export async function makeAdmin(c: Ctx, phone: string) {
  const w = await login(c, phone, 'Admin');
  await c.prisma.user.update({ where: { id: w.id }, data: { role: 'ADMIN' } });
  return w;
}

/** Walks the real flow: apply, then an admin approves. Returns the Guruswami and the code. */
export async function makeGuru(c: Ctx, admin: Who, phone: string, name: string) {
  const w = await login(c, phone, name);
  await c.http().patch('/v1/me').set(auth(w)).send({ priorDeekshas: 5 }).expect(200); // the minimum to apply
  await c.http().post('/v1/guru/applications').set(auth(w)).send({ fullName: name, location: 'Guntur', deekshaCount: 25, pilgrimageCount: 20, experience: 'Guided Mandala groups for many years.' }).expect(201);
  const apps = await c.http().get('/v1/admin/applications?status=SUBMITTED').set(auth(admin)).expect(200);
  const a = apps.body.find((x: any) => x.fullName === name);
  const d = await c.http().post(`/v1/admin/applications/${a.id}/decision`).set(auth(admin)).send({ decision: 'APPROVE' }).expect(200);
  return { ...w, code: d.body.code as string };
}

export { seed, request };
