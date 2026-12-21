import { auth, boot, Ctx, login, makeAdmin, makeGuru, seed, Who } from './helpers';
import { loadConfig } from '../src/common/config';
import { HttpStatus, NotFoundException } from '@nestjs/common';
import { GENERIC_ERROR, SafeErrorsFilter } from '../src/common/errors.filter';
import { GURU_CODE, normaliseGuruCode } from '../src/common/guru-code';

let c: Ctx;
let admin: Who;

beforeAll(async () => {
  c = await boot();
  await seed(c.prisma as any, true);
  admin = await makeAdmin(c, '9000000001');
});
afterAll(async () => { await c.app.close(); });

describe('auth and roles', () => {
  it('health is public', async () => { await c.http().get('/v1/health').expect(200); });

  it('rejects calls with no token', async () => {
    await c.http().get('/v1/me').expect(401);
    await c.http().get('/v1/content/today').expect(401);
  });

  it('returns the OTP only in dev mode, and production config refuses weak secrets', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' } as any)).toThrow();
    expect(() => loadConfig({} as any)).toThrow(); // a forgotten NODE_ENV is treated as production
    expect(loadConfig({ NODE_ENV: 'development' } as any).otpDevMode).toBe(false); // dev codes need OTP_MODE=dev too
    expect(loadConfig({ NODE_ENV: 'development', OTP_MODE: 'dev' } as any).otpDevMode).toBe(true);
    const prod = loadConfig({ NODE_ENV: 'production', JWT_ACCESS_SECRET: 'x'.repeat(40), OTP_PEPPER: 'y'.repeat(40), OTP_MODE: 'dev' } as any);
    expect(prod.otpDevMode).toBe(false); // production never exposes codes, even if OTP_MODE=dev is left set
  });

  it('an OTP works once, a wrong code fails', async () => {
    const phone = '9000000010';
    const r = await c.http().post('/v1/auth/otp/request').send({ phone }).expect(200);
    await c.http().post('/v1/auth/otp/verify').send({ phone, code: r.body.devCode === '000000' ? '111111' : '000000' }).expect(401);
    await c.http().post('/v1/auth/otp/verify').send({ phone, code: r.body.devCode }).expect(200);
    await c.http().post('/v1/auth/otp/verify').send({ phone, code: r.body.devCode }).expect(401);
  });

  it('a profile can pick any of the six pooja languages, and nothing else', async () => {
    const w = await login(c, '9000000013', 'Murugan');
    for (const language of ['ta', 'kn', 'ml', 'hi', 'en', 'te']) {
      await c.http().patch('/v1/me').set(auth(w)).send({ language }).expect(200);
      expect((await c.http().get('/v1/me').set(auth(w))).body.language).toBe(language);
    }
    await c.http().patch('/v1/me').set(auth(w)).send({ language: 'fr' }).expect(400);
  });

  it('a new account is always a Swami, and no API accepts a role', async () => {
    const w = await login(c, '9000000011', 'Ravi');
    expect((await c.http().get('/v1/me').set(auth(w))).body.role).toBe('SWAMI');
    for (const body of [{ role: 'ADMIN' }, { role: 'GURUSWAMI' }, { status: 'ACTIVE' }, { phone: '9111111111' }]) {
      await c.http().patch('/v1/me').set(auth(w)).send(body).expect(400);
    }
    // Sending a role at sign-in is rejected too.
    await c.http().post('/v1/auth/otp/request').send({ phone: '9000000012', role: 'ADMIN' }).expect(400);
    expect((await c.prisma.user.findUnique({ where: { id: w.id } }))!.role).toBe('SWAMI');
  });

  it('keeps Swamis out of admin and Guru Swamy routes', async () => {
    const w = await login(c, '9000000013', 'Kiran');
    await c.http().get('/v1/admin/applications').set(auth(w)).expect(403);
    await c.http().get('/v1/guru/associations').set(auth(w)).expect(403);
    await c.http().get('/v1/guru/events').set(auth(w)).expect(403);
    await c.http().post('/v1/admin/content').set(auth(w)).send({}).expect(403);
  });

  it('rotates refresh tokens and ends all sessions if one is reused', async () => {
    const w = await login(c, '9000000014', 'Hari');
    const r1 = await c.http().post('/v1/auth/refresh').send({ refreshToken: w.refresh }).expect(200);
    await c.http().post('/v1/auth/refresh').send({ refreshToken: w.refresh }).expect(401); // reuse
    await c.http().post('/v1/auth/refresh').send({ refreshToken: r1.body.refreshToken }).expect(401); // family revoked
  });

  it('has no ranking or leaderboard endpoint', async () => {
    const w = await login(c, '9000000015', 'Mohan');
    for (const p of ['/v1/leaderboard', '/v1/rankings', '/v1/content/leaderboard', '/v1/swamis']) await c.http().get(p).set(auth(w)).expect(404);
  });
});

describe('Guru Swamy verification', () => {
  it('needs the minimum pilgrimages, then admin approval makes the role', async () => {
    const w = await login(c, '9000000020', 'Venkat');
    const body = { fullName: 'Venkat', location: 'Eluru', deekshaCount: 10, pilgrimageCount: 5, experience: 'Guides a small group at the temple.' };
    await c.http().post('/v1/guru/applications').set(auth(w)).send(body).expect(400);
    await c.http().post('/v1/guru/applications').set(auth(w)).send({ ...body, pilgrimageCount: 19 }).expect(400); // fewer than 5 Deekshas
    await c.http().patch('/v1/me').set(auth(w)).send({ priorDeekshas: 4 }).expect(200);
    await c.http().post('/v1/deeksha').set(auth(w)).send({}).expect(201); // 4 earlier + this one = 5
    await c.http().post('/v1/guru/applications').set(auth(w)).send({ ...body, pilgrimageCount: 19 }).expect(201);
    await c.http().post('/v1/guru/applications').set(auth(w)).send({ ...body, pilgrimageCount: 19 }).expect(409);
    expect((await c.http().get('/v1/me').set(auth(w))).body.role).toBe('SWAMI'); // applying changes nothing

    const a = (await c.http().get('/v1/admin/applications?status=SUBMITTED').set(auth(admin))).body.find((x: any) => x.fullName === 'Venkat');
    expect(a.phone).toBe('+919000000020'); // admin sees contact details
    await c.http().post(`/v1/admin/applications/${a.id}/decision`).set(auth(w)).send({ decision: 'APPROVE' }).expect(403);
    await c.http().post(`/v1/admin/applications/${a.id}/decision`).set(auth(admin)).send({ decision: 'REJECT' }).expect(400); // needs a reason
    const ok = await c.http().post(`/v1/admin/applications/${a.id}/decision`).set(auth(admin)).send({ decision: 'APPROVE' }).expect(200);
    expect(ok.body.code).toMatch(GURU_CODE);
    const me = (await c.http().get('/v1/me').set(auth(w))).body;
    expect(me.role).toBe('GURUSWAMI');
    expect(me.guru.code).toBe(ok.body.code);
    await c.http().post(`/v1/admin/applications/${a.id}/decision`).set(auth(admin)).send({ decision: 'APPROVE' }).expect(409);
    const log = await c.prisma.auditLog.findFirst({ where: { action: 'GURU_APPLICATION_APPROVE', targetId: a.id } });
    expect(log?.actorId).toBe(admin.id);
  });

  it('lets an applicant resubmit after a rejection with a reason', async () => {
    const w = await login(c, '9000000021', 'Sita Ram');
    const body = { fullName: 'Sita Ram', location: 'Tenali', deekshaCount: 3, pilgrimageCount: 20, experience: 'Guided a Mandala group twice.' };
    await c.http().patch('/v1/me').set(auth(w)).send({ priorDeekshas: 5 }).expect(200);
    await c.http().post('/v1/guru/applications').set(auth(w)).send(body).expect(201);
    const a = (await c.http().get('/v1/admin/applications').set(auth(admin))).body.find((x: any) => x.fullName === 'Sita Ram');
    await c.http().post(`/v1/admin/applications/${a.id}/decision`).set(auth(admin)).send({ decision: 'MORE_INFO', note: 'Please add a referee.' }).expect(200);
    const mine = (await c.http().get('/v1/guru/applications/mine').set(auth(w))).body.application;
    expect(mine.status).toBe('MORE_INFO');
    expect(mine.decisionNote).toBe('Please add a referee.');
    await c.http().post('/v1/guru/applications').set(auth(w)).send({ ...body, referees: 'Temple secretary, Tenali' }).expect(201);
    expect((await c.http().get('/v1/guru/applications/mine').set(auth(w))).body.application.status).toBe('SUBMITTED');
  });
});

describe('Deeksha and its Guru Swamy, the same as in Profile', () => {
  it('keeps a different tag on each Deeksha and allows a change inside one', async () => {
    const guruA = await makeGuru(c, admin, '9000000030', 'Ramesh Swami');
    const guruB = await makeGuru(c, admin, '9000000031', 'Narayana Swami');
    const w = await login(c, '9000000032', 'Ravi Teja');
    await c.http().patch('/v1/me').set(auth(w)).send({ priorDeekshas: 1 }).expect(200);
    for (const g of [guruA, guruB]) await c.http().patch('/v1/guru/profile').set(auth(g)).send({ autoApprove: true }).expect(200);

    const d1 = (await c.http().post('/v1/deeksha').set(auth(w)).send({ startDate: '2026-01-01' }).expect(201)).body.active;
    expect(d1.number).toBe(2); // one earlier Deeksha plus this one
    await c.http().post('/v1/deeksha').set(auth(w)).send({}).expect(409); // only one active at a time
    await c.http().post(`/v1/deeksha/${d1.id}/guru-tag`).set(auth(w)).send({ guruCode: guruA.code, fromDate: '2026-01-01' }).expect(201);
    await c.http().post(`/v1/deeksha/${d1.id}/guru-tag`).set(auth(w)).send({ guruName: 'Subbarao Swami', fromDate: '2026-01-10' }).expect(201); // change inside the same Deeksha
    await c.http().post(`/v1/deeksha/${d1.id}/complete`).set(auth(w)).send({ endDate: '2026-02-20' }).expect(200);

    const d2 = (await c.http().post('/v1/deeksha').set(auth(w)).send({ startDate: '2026-11-01' }).expect(201)).body.active;
    expect(d2.number).toBe(3);
    expect(d2.guruTags).toHaveLength(0); // no tag until the Swami chooses one
    await c.http().post(`/v1/deeksha/${d2.id}/guru-tag`).set(auth(w)).send({ guruCode: guruB.code, fromDate: '2026-11-01' }).expect(201);

    const v = (await c.http().get('/v1/deeksha').set(auth(w))).body;
    const rec = v.records[0];
    expect(rec.guruTags.map((t: any) => [t.name, t.from, t.to, t.code])).toEqual([
      ['Ramesh Swami', '2026-01-01', '2026-01-10', guruA.code],
      ['Subbarao Swami', '2026-01-10', '2026-02-20', null],
    ]);
    expect(v.active.guruTags[0]).toMatchObject({ name: 'Narayana Swami', code: guruB.code, to: null });

    // Tagging a Guruswami on the app linked them in Profile; the off-app tag ended the link to Ramesh Swami.
    const links = (await c.http().get('/v1/associations').set(auth(w))).body;
    expect(links.map((a: any) => [a.guru.name, a.status])).toEqual([['Narayana Swami', 'ACTIVE']]);

    // Removing the tag on the current Deeksha also ends the link in Profile.
    await c.http().delete(`/v1/deeksha/${d2.id}/guru-tag`).set(auth(w)).expect(200);
    expect((await c.http().get('/v1/deeksha').set(auth(w))).body.active.guruTags[0].to).not.toBeNull();
    expect((await c.http().get('/v1/associations').set(auth(w))).body).toHaveLength(0);
  });

  it('tagging a Guru Swamy who approves requests sends a request, and the tag follows when they accept', async () => {
    const g = await makeGuru(c, admin, '9000000033', 'Tagged Guru');
    const w = await login(c, '9000000034', 'Tagger');
    const d = (await c.http().post('/v1/deeksha').set(auth(w)).send({}).expect(201)).body.active;
    const v = (await c.http().post(`/v1/deeksha/${d.id}/guru-tag`).set(auth(w)).send({ guruCode: g.code }).expect(201)).body;
    expect(v.active.guruTags).toHaveLength(0); // waiting for the Guruswami
    const reqs = (await c.http().get('/v1/guru/associations').set(auth(g))).body;
    expect(reqs.map((a: any) => a.status)).toEqual(['PENDING']);
    expect((await c.http().get('/v1/me/notifications').set(auth(g))).body.map((n: any) => n.type)).toEqual(['JOIN_REQUEST']);
    await c.http().post(`/v1/guru/associations/${reqs[0].id}/accept`).set(auth(g)).expect(200);
    expect((await c.http().get('/v1/deeksha').set(auth(w))).body.active.guruTags[0]).toMatchObject({ name: 'Tagged Guru', code: g.code, to: null });

    // Leaving in Profile closes the tag; joining in Profile tags them again.
    await c.http().delete(`/v1/associations/${reqs[0].id}`).set(auth(w)).expect(200);
    expect((await c.http().get('/v1/deeksha').set(auth(w))).body.active.guruTags.filter((t: any) => !t.to)).toHaveLength(0);
  });

  it('a Deeksha started by a linked Swami carries their Guru Swamy from day one', async () => {
    const g = await makeGuru(c, admin, '9000000037', 'Linked Guru');
    await c.http().patch('/v1/guru/profile').set(auth(g)).send({ autoApprove: true }).expect(200);
    const w = await login(c, '9000000038', 'Linked Swami');
    await c.http().post('/v1/associations').set(auth(w)).send({ code: g.code }).expect(201);
    const d = (await c.http().post('/v1/deeksha').set(auth(w)).send({ startDate: '2026-12-01' }).expect(201)).body.active;
    expect(d.guruTags).toEqual([expect.objectContaining({ name: 'Linked Guru', code: g.code, from: '2026-12-01', to: null })]);
  });

  it('refuses another Swami’s Deeksha and bad dates', async () => {
    const a = await login(c, '9000000035', 'Owner');
    const b = await login(c, '9000000036', 'Other');
    const d = (await c.http().post('/v1/deeksha').set(auth(a)).send({ startDate: '2026-12-01' }).expect(201)).body.active;
    await c.http().post(`/v1/deeksha/${d.id}/guru-tag`).set(auth(b)).send({ guruName: 'X Swami' }).expect(404);
    await c.http().post(`/v1/deeksha/${d.id}/complete`).set(auth(b)).send({}).expect(404);
    await c.http().post(`/v1/deeksha/${d.id}/guru-tag`).set(auth(a)).send({ guruName: 'X Swami', fromDate: '2026-11-01' }).expect(400); // before the Deeksha began
    await c.http().post('/v1/deeksha').set(auth(b)).send({ startDate: '2999-01-01' }).expect(400);
  });
});

describe('links between Swami and Guru Swamy, sharing and notifications', () => {
  let guru: Awaited<ReturnType<typeof makeGuru>>;
  let swami: Who;
  let assoc: string;

  beforeAll(async () => {
    guru = await makeGuru(c, admin, '9000000040', 'Satya Swami');
    swami = await login(c, '9000000041', 'Mani Kanta');
    await c.http().post('/v1/deeksha').set(auth(swami)).send({}).expect(201);
  });

  it('a code only finds a Guru Swamy and never grants access', async () => {
    const found = await c.http().get('/v1/gurus/lookup?code=' + guru.code.toLowerCase()).set(auth(swami)).expect(200);
    expect(found.body).toMatchObject({ code: guru.code, name: 'Satya Swami' });
    expect(JSON.stringify(found.body)).not.toMatch(/phone|9000000040|lat|lon/i);
    await c.http().get('/v1/gurus/lookup?code=AYY-ZZZZZZ').set(auth(swami)).expect(404);
    // The number alone, or the code typed loosely, finds the same Guruswami.
    const digits = guru.code.slice(4);
    for (const typed of [digits, `ayy ${digits}`, `AYY${digits}`]) {
      expect(normaliseGuruCode(typed)).toBe(guru.code);
      await c.http().get('/v1/gurus/lookup?code=' + encodeURIComponent(typed)).set(auth(swami)).expect(200);
    }
    await c.http().get('/v1/gurus/lookup?code=' + guru.code).set(auth(guru)).expect(403); // a Guruswami does not look up Guruswamis
  });

  it('a request starts pending, shows the Guru Swamy only a name and city, and exposes nothing else', async () => {
    const r = await c.http().post('/v1/associations').set(auth(swami)).send({ code: guru.code, via: 'CODE', share: { pooja: true } }).expect(201);
    assoc = r.body.id;
    expect(r.body.status).toBe('PENDING');
    await c.http().post('/v1/associations').set(auth(swami)).send({ code: guru.code }).expect(409);
    const list = (await c.http().get('/v1/guru/associations').set(auth(guru)).expect(200)).body;
    expect(list).toHaveLength(1);
    expect(list[0].swami).toEqual({ name: 'Mani Kanta', city: 'Guntur' }); // nothing more before approval
    expect(list[0].share).toBeUndefined();
    expect(JSON.stringify(list)).not.toMatch(/9000000041|phone|deeksha/i);
    await c.http().get(`/v1/guru/associations/${assoc}/summary`).set(auth(guru)).expect(404); // pending: no data
    const n = (await c.http().get('/v1/me/notifications').set(auth(guru))).body;
    expect(n[0].text).toBe('Mani Kanta asked to join you');
  });

  it('only the named Guru Swamy can accept, and a Swami cannot approve themself', async () => {
    const other = await makeGuru(c, admin, '9000000042', 'Other Guru');
    await c.http().post(`/v1/guru/associations/${assoc}/accept`).set(auth(other)).expect(404);
    await c.http().post(`/v1/guru/associations/${assoc}/accept`).set(auth(swami)).expect(403);
    await c.http().post(`/v1/guru/associations/${assoc}/accept`).set(auth(guru)).expect(200);
  });

  it('shows only what the Swami shares, and only notifies for shared items', async () => {
    const s = (await c.http().get(`/v1/guru/associations/${assoc}/summary`).set(auth(guru)).expect(200)).body;
    expect(s.poojaToday).toBe(false);
    expect(s.deeksha).toBeUndefined(); // not shared
    expect(s.niyamamToday).toBeUndefined();
    expect(JSON.stringify(s)).not.toMatch(/9000000041|phone/);

    await c.http().put('/v1/pooja/today').set(auth(swami)).send({}).expect(200);
    await c.http().put('/v1/niyamam/today').set(auth(swami)).send({ done: 5, total: 5 }).expect(200); // not shared: silent
    const n = (await c.http().get('/v1/me/notifications').set(auth(guru))).body;
    expect(n.filter((x: any) => x.type === 'POOJA_DONE')).toHaveLength(0); // daily pooja is tracked as Niyamalu only
    expect(n.filter((x: any) => x.type === 'NIYAMAM_DONE')).toHaveLength(0);
    expect((await c.http().get(`/v1/guru/associations/${assoc}/summary`).set(auth(guru))).body.poojaToday).toBe(true);
  });

  it('the Swami can add and withdraw sharing at any time', async () => {
    await c.http().patch(`/v1/associations/${assoc}/share`).set(auth(swami)).send({ deeksha: true, niyamam: true }).expect(200);
    const s = (await c.http().get(`/v1/guru/associations/${assoc}/summary`).set(auth(guru))).body;
    expect(s.deeksha).toMatchObject({ number: 1, dayNumber: 1 });
    await c.http().put('/v1/niyamam/today').set(auth(swami)).send({ done: 3, total: 5 }).expect(200);
    await c.http().put('/v1/niyamam/today').set(auth(swami)).send({ done: 5, total: 5 }).expect(200);
    expect((await c.http().get('/v1/me/notifications').set(auth(guru))).body.some((x: any) => x.type === 'NIYAMAM_DONE')).toBe(true);

    await c.http().patch(`/v1/associations/${assoc}/share`).set(auth(swami)).send({ pooja: false, deeksha: false }).expect(200);
    const s2 = (await c.http().get(`/v1/guru/associations/${assoc}/summary`).set(auth(guru))).body;
    expect(s2.poojaToday).toBeUndefined();
    expect(s2.deeksha).toBeUndefined();
  });

  it('respects the Guru Swamy’s notification switches', async () => {
    await c.http().patch('/v1/guru/profile').set(auth(guru)).send({ notifyNiyamam: false }).expect(200);
    await c.http().put('/v1/niyamam/today').set(auth(swami)).send({ done: 1, total: 5 }).expect(200);
    const before = (await c.http().get('/v1/me/notifications').set(auth(guru))).body.length;
    await c.http().put('/v1/niyamam/today').set(auth(swami)).send({ done: 5, total: 5 }).expect(200);
    expect((await c.http().get('/v1/me/notifications').set(auth(guru))).body.length).toBe(before);
    await c.http().post('/v1/me/notifications/read').set(auth(guru)).expect(200);
    expect((await c.http().get('/v1/me/notifications').set(auth(guru))).body.every((x: any) => x.read)).toBe(true);
  });

  it('ending the link removes all access and clears sharing', async () => {
    await c.http().delete(`/v1/associations/${assoc}`).set(auth(swami)).expect(200);
    await c.http().get(`/v1/guru/associations/${assoc}/summary`).set(auth(guru)).expect(404);
    expect((await c.http().get('/v1/associations').set(auth(swami))).body).toHaveLength(0);
    const row = await c.prisma.association.findUnique({ where: { id: assoc } });
    expect([row!.status, row!.sharePooja, row!.shareDeeksha]).toEqual(['ENDED', false, false]);
  });

  it('a Guru Swamy can approve requests automatically, and the Swami is told before joining', async () => {
    const g = await makeGuru(c, admin, '9000000180', 'Auto Guru');
    const waiting = await login(c, '9000000181', 'Early Swami');
    const swami = await login(c, '9000000182', 'Auto Swami');
    const later = await login(c, '9000000183', 'Later Swami');
    // A request made before the switch stays for the Guruswami to decide.
    const early = (await c.http().post('/v1/associations').set(auth(waiting)).send({ code: g.code }).expect(201)).body;
    expect(early.status).toBe('PENDING');

    expect((await c.http().patch('/v1/guru/profile').set(auth(g)).send({ autoApprove: true }).expect(200)).body.autoApprove).toBe(true);
    expect((await c.http().get('/v1/me').set(auth(g))).body.guru.autoApprove).toBe(true);
    await c.http().patch('/v1/guru/profile').set(auth(swami)).send({ autoApprove: true }).expect(403); // a Swami has no such switch
    expect((await c.http().get(`/v1/gurus/lookup?code=${g.code}`).set(auth(swami)).expect(200)).body.autoApprove).toBe(true);

    const a = (await c.http().post('/v1/associations').set(auth(swami)).send({ code: g.code, share: { pooja: true } }).expect(201)).body;
    expect(a.status).toBe('ACTIVE');
    expect((await c.http().get(`/v1/guru/associations/${a.id}/summary`).set(auth(g)).expect(200)).body).toHaveProperty('poojaToday', false);
    const notes = (await c.http().get('/v1/me/notifications').set(auth(g))).body.map((n: any) => n.text);
    expect(notes).toContain('Auto Swami joined you (approved automatically)');
    expect(notes).toContain('Early Swami asked to join you');
    const pending = (await c.http().get('/v1/guru/associations?status=PENDING').set(auth(g))).body.map((x: any) => x.id);
    expect(pending).toEqual([early.id]);

    // Switched off again: the next Swami waits.
    await c.http().patch('/v1/guru/profile').set(auth(g)).send({ autoApprove: false }).expect(200);
    expect((await c.http().post('/v1/associations').set(auth(later)).send({ code: g.code }).expect(201)).body.status).toBe('PENDING');
  });

  it('a Guru Swamy cannot join a Guru Swamy', async () => {
    const g2 = await makeGuru(c, admin, '9000000043', 'Another Guru');
    await c.http().post('/v1/associations').set(auth(g2)).send({ code: guru.code }).expect(403);
  });
});

describe('nearby Guru Swamy search', () => {
  it('lists only active Guru Swamys who appear in search, with rounded distance and no exact location', async () => {
    const g1 = await makeGuru(c, admin, '9000000050', 'Guntur Guru');
    const g2 = await makeGuru(c, admin, '9000000051', 'Hidden Guru');
    const g3 = await makeGuru(c, admin, '9000000052', 'Hyderabad Guru');
    const s = await login(c, '9000000053', 'Searcher');
    const place = async (q: string) => (await c.http().get('/v1/places?q=' + q).set(auth(s))).body[0];
    const guntur = await place('Guntur');
    const vja = await place('Vijayawada');
    const hyd = await place('Hyderabad');

    await c.http().patch('/v1/guru/profile').set(auth(g1)).send({ appearInNearby: true }).expect(400); // needs a place first
    await c.http().patch('/v1/guru/profile').set(auth(g1)).send({ placeId: guntur.id, appearInNearby: true, intro: 'Leads a Mandala group.' }).expect(200);
    await c.http().patch('/v1/guru/profile').set(auth(g3)).send({ placeId: hyd.id, appearInNearby: true }).expect(200);
    await c.http().patch('/v1/guru/profile').set(auth(g2)).send({ placeId: guntur.id, appearInNearby: false }).expect(200); // has a place, turned it off

    const r25 = (await c.http().get('/v1/gurus/nearby?place=Guntur&radiusKm=25').set(auth(s)).expect(200)).body;
    expect(r25.results.map((x: any) => x.name)).toEqual(['Guntur Guru']);
    expect(JSON.stringify(r25)).not.toMatch(/lat|lon|phone|900000005/i);
    expect(r25.results[0].withinKm % 5).toBe(0);

    // Vijayawada to Guntur is about 32 km: out at 25 km, in at 50 km.
    expect((await c.http().get('/v1/gurus/nearby?place=Vijayawada&radiusKm=25').set(auth(s))).body.results).toHaveLength(0);
    const r50 = (await c.http().get('/v1/gurus/nearby?place=Vijayawada&radiusKm=50').set(auth(s))).body;
    expect(r50.results.map((x: any) => x.name)).toEqual(['Guntur Guru']);
    expect(r50.results[0].withinKm).toBeGreaterThanOrEqual(30);
    expect((await c.http().get('/v1/gurus/nearby?place=Hyderabad&radiusKm=100').set(auth(s))).body.results.map((x: any) => x.name)).toEqual(['Hyderabad Guru']);

    await c.http().get('/v1/gurus/nearby?place=Guntur&radiusKm=7').set(auth(s)).expect(400);
    await c.http().get('/v1/gurus/nearby?place=Atlantis&radiusKm=25').set(auth(s)).expect(404);
    await c.http().get('/v1/gurus/nearby?lat=16.3&lon=80.4&radiusKm=25').set(auth(s)).expect(400); // no raw coordinates
    void vja;

    // Searching from a picked place id gives the same, and a bad id is refused.
    expect((await c.http().get(`/v1/gurus/nearby?placeId=${guntur.id}&radiusKm=25`).set(auth(s))).body.results.map((x: any) => x.name)).toEqual(['Guntur Guru']);
    await c.http().get('/v1/gurus/nearby?placeId=not-a-uuid&radiusKm=25').set(auth(s)).expect(400);

    // Appearing is on by default, and a Guruswami with no place in their settings is found by their profile city.
    const g4 = await makeGuru(c, admin, '9000000054', 'Profile City Guru');
    await c.http().patch('/v1/me').set(auth(g4)).send({ placeId: vja.id }).expect(200);
    const near = (await c.http().get('/v1/gurus/nearby?place=Vijayawada&radiusKm=25').set(auth(s))).body.results.map((x: any) => x.name);
    expect(near).toEqual(['Profile City Guru']);
    expect((await c.http().get('/v1/me').set(auth(g4))).body.guru.placeSet).toBe(true);

    // Deactivating hides the Guruswami from search and from code lookup, and a join request fails.
    await c.http().post(`/v1/admin/gurus/${g1.id}/deactivate`).set(auth(admin)).send({ note: 'Under review' }).expect(200);
    expect((await c.http().get('/v1/gurus/nearby?place=Guntur&radiusKm=25').set(auth(s))).body.results).toHaveLength(0);
    await c.http().get('/v1/gurus/lookup?code=' + g1.code).set(auth(s)).expect(404);
    await c.http().post('/v1/associations').set(auth(s)).send({ code: g1.code }).expect(404);
    await c.http().post(`/v1/admin/gurus/${g1.id}/reactivate`).set(auth(admin)).expect(200);
  });
});

describe('Irumudi checklist in Community', () => {
  it('is visible only to Swamis with an active link, and updates keep ticks', async () => {
    const g = await makeGuru(c, admin, '9000000060', 'Checklist Guru');
    const linked = await login(c, '9000000061', 'Linked');
    const stranger = await login(c, '9000000062', 'Stranger');
    const pending = await login(c, '9000000063', 'Pending');

    await c.http().put('/v1/guru/irumudi').set(auth(g)).send({ note: 'Pack the night before.', items: ['Irumudi bag', 'Ghee coconut', 'Towel'] }).expect(200);
    const a = (await c.http().post('/v1/associations').set(auth(linked)).send({ code: g.code }).expect(201)).body.id;
    await c.http().post(`/v1/guru/associations/${a}/accept`).set(auth(g)).expect(200);
    await c.http().post('/v1/associations').set(auth(pending)).send({ code: g.code }).expect(201);

    const list = (await c.http().get('/v1/community/irumudi').set(auth(linked)).expect(200)).body;
    expect(list).toHaveLength(1);
    expect(list[0].guru.code).toBe(g.code);
    expect(list[0].items.map((i: any) => i.text)).toEqual(['Irumudi bag', 'Ghee coconut', 'Towel']);
    expect((await c.http().get('/v1/community/irumudi').set(auth(stranger))).body).toHaveLength(0);
    expect((await c.http().get('/v1/community/irumudi').set(auth(pending))).body).toHaveLength(0); // pending is not enough

    const [i1, i2] = list[0].items;
    await c.http().put(`/v1/community/irumudi/items/${i1.id}/tick`).set(auth(stranger)).send({ done: true }).expect(403);
    await c.http().put(`/v1/community/irumudi/items/${i1.id}/tick`).set(auth(pending)).send({ done: true }).expect(403);
    await c.http().put(`/v1/community/irumudi/items/${i1.id}/tick`).set(auth(linked)).send({ done: true }).expect(200);
    await c.http().put(`/v1/community/irumudi/items/${i2.id}/tick`).set(auth(linked)).send({ done: true }).expect(200);

    // The Guruswami edits: one item removed, one added. The ticks on kept items stay.
    await c.http().put('/v1/guru/irumudi').set(auth(g)).send({ items: ['Irumudi bag', 'Towel', 'Camphor'] }).expect(200);
    const after = (await c.http().get('/v1/community/irumudi').set(auth(linked))).body[0].items;
    expect(after.map((i: any) => [i.text, i.done])).toEqual([['Irumudi bag', true], ['Towel', false], ['Camphor', false]]);
    await c.http().put(`/v1/community/irumudi/items/${i2.id}/tick`).set(auth(linked)).send({ done: true }).expect(403); // removed item

    // The checklist is the Swami's own. A different Guruswami cannot change it.
    const g2 = await makeGuru(c, admin, '9000000064', 'Second Guru');
    await c.http().put('/v1/guru/irumudi').set(auth(g2)).send({ items: ['Other list'] }).expect(200);
    expect((await c.http().get('/v1/community/irumudi').set(auth(linked))).body).toHaveLength(1);

    await c.http().delete('/v1/guru/irumudi').set(auth(g)).expect(200);
    expect((await c.http().get('/v1/community/irumudi').set(auth(linked))).body).toHaveLength(0);
  });
});

describe('events', () => {
  // Dates far ahead, so the test does not depend on the day it runs.
  const at = (day: string, time = '18:00') => `${day}T${time}:00+05:30`;

  it('a Guru Swamy event carries its details, keeps to its Swamis limit, and can be open to everyone nearby', async () => {
    const g = await makeGuru(c, admin, '9000000095', 'Host Guru');
    const s1 = await login(c, '9000000096', 'First Swami');
    const s2 = await login(c, '9000000097', 'Second Swami');
    const hyd = (await c.http().get('/v1/places?q=Hyderabad').set(auth(s1))).body[0];
    await c.http().post('/v1/guru/events').set(auth(g)).send({ title: 'No category', startsAt: at('2098-11-01') }).expect(400);
    await c.http().post('/v1/guru/events').set(auth(g)).send({ title: 'Open, no city', category: 'BHAJAN', startsAt: at('2098-11-01'), openToAll: true }).expect(400);
    await c.http().post('/v1/guru/events').set(auth(g)).send({ title: 'Bad map', category: 'BHAJAN', startsAt: at('2098-11-01'), mapsUrl: 'https://example.com/x' }).expect(400);
    const body = {
      title: 'Padi pooja at home', category: 'PADI_POOJA', startsAt: at('2098-11-02'), placeId: hyd.id, capacity: 1, openToAll: true,
      hostName: 'Ramana', hostPhone: '+91 98480 22338', mapsUrl: 'https://maps.app.goo.gl/abc123', meals: ['BIKSHA', 'ALPAHARAM'], details: 'Bring your own plate.',
    };
    const ev = (await c.http().post('/v1/guru/events').set(auth(g)).send(body).expect(201)).body;
    expect(ev).toMatchObject({ category: 'PADI_POOJA', capacity: 1, openToAll: true, hostName: 'Ramana', meals: ['BIKSHA', 'ALPAHARAM'], details: 'Bring your own plate.' });

    // Open to everyone: Swamis who are not linked see it too, and one place means the second Swami cannot join.
    const see = async (w: Who) => (await c.http().get('/v1/community/events').set(auth(w))).body.find((e: any) => e.id === ev.id);
    expect(await see(s1)).toBeTruthy();
    await c.http().put(`/v1/community/events/${ev.id}/response`).set(auth(s1)).send({ interested: true }).expect(200);
    await c.http().put(`/v1/community/events/${ev.id}/response`).set(auth(s2)).send({ interested: true }).expect(409);
    await c.http().put(`/v1/community/events/${ev.id}/response`).set(auth(s1)).send({ interested: true }).expect(200); // keeps their place
    await c.http().put(`/v1/community/events/${ev.id}/response`).set(auth(s2)).send({ interested: false }).expect(200); // not coming is always fine

    // For the Guru Swamy's own Swamis only, strangers no longer see it.
    await c.http().patch(`/v1/guru/events/${ev.id}`).set(auth(g)).send({ ...body, openToAll: false }).expect(200);
    expect(await see(s1)).toBeUndefined();
  });

  it('shows a Guru Swamy’s events only to Swamis with an active link', async () => {
    const g = await makeGuru(c, admin, '9000000090', 'Event Guru');
    const linked = await login(c, '9000000091', 'Linked Swami');
    const stranger = await login(c, '9000000092', 'Stranger Swami');
    await c.http().post('/v1/guru/events').set(auth(linked)).send({ title: 'Nope' }).expect(403);
    const ev = (await c.http().post('/v1/guru/events').set(auth(g)).send({ title: 'Monthly pooja', category: 'SPECIAL_POOJA', startsAt: at('2098-12-19'), venue: 'Sri Ayyappa Temple' }).expect(201)).body;
    const a = (await c.http().post('/v1/associations').set(auth(linked)).send({ code: g.code }).expect(201)).body.id;
    const mine = async (w: Who) => (await c.http().get('/v1/community/events').set(auth(w)).expect(200)).body.filter((e: any) => e.by === 'GURU');
    expect(await mine(linked)).toHaveLength(0); // pending: nothing yet
    await c.http().post(`/v1/guru/associations/${a}/accept`).set(auth(g)).expect(200);
    expect(await mine(linked)).toEqual([
      expect.objectContaining({ id: ev.id, title: 'Monthly pooja', category: 'SPECIAL_POOJA', capacity: null, openToAll: false, startsAt: '2098-12-19T12:30:00.000Z', allDay: false, when: '', venue: 'Sri Ayyappa Temple', by: 'GURU', guru: 'Event Guru', interested: 0, notInterested: 0, myResponse: null, own: false }),
    ]);
    expect(await mine(stranger)).toHaveLength(0);
    expect(await mine(g)).toHaveLength(1); // a Guruswami sees their own

    // A deactivated Guruswami's events disappear.
    await c.http().post(`/v1/admin/gurus/${g.id}/deactivate`).set(auth(admin)).send({ note: 'Check' }).expect(200);
    expect(await mine(linked)).toHaveLength(0);
    await c.http().post(`/v1/admin/gurus/${g.id}/reactivate`).set(auth(admin)).expect(200);
    expect(await mine(linked)).toHaveLength(1);

    const other = await makeGuru(c, admin, '9000000093', 'Other Event Guru');
    await c.http().delete(`/v1/guru/events/${ev.id}`).set(auth(other)).expect(404); // not theirs
    await c.http().delete(`/v1/guru/events/${ev.id}`).set(auth(g)).expect(200);
    expect(await mine(linked)).toHaveLength(0);
  });

  it('shows admin events to everyone, mixed with Guru Swamy events and sorted by date', async () => {
    const g = await makeGuru(c, admin, '9000000094', 'Sort Guru');
    const swami = await login(c, '9000000095', 'Sort Swami');
    const loner = await login(c, '9000000096', 'Unlinked Swami');
    const a = (await c.http().post('/v1/associations').set(auth(swami)).send({ code: g.code }).expect(201)).body.id;
    await c.http().post(`/v1/guru/associations/${a}/accept`).set(auth(g)).expect(200);

    await c.http().post('/v1/admin/events').set(auth(swami)).send({ title: 'Nope' }).expect(403); // only admins post for everyone
    await c.http().post('/v1/admin/events').set(auth(admin)).send({ title: 'Past', startsAt: at('2001-01-01') }).expect(400);
    const tbc = (await c.http().post('/v1/admin/events').set(auth(admin)).send({ title: 'Ayyappa Weekly Pooja' }).expect(201)).body;
    const late = (await c.http().post('/v1/admin/events').set(auth(admin)).send({ title: 'Late admin', startsAt: at('2099-03-01'), allDay: true }).expect(201)).body;
    const early = (await c.http().post('/v1/admin/events').set(auth(admin)).send({ title: 'Early admin', startsAt: at('2099-01-01'), venue: 'Sannidhanam' }).expect(201)).body;
    const mid = (await c.http().post('/v1/guru/events').set(auth(g)).send({ title: 'Guru bhajan', category: 'BHAJAN', startsAt: at('2099-02-01') }).expect(201)).body;

    const ids = async (w: Who) => (await c.http().get('/v1/community/events').set(auth(w)).expect(200)).body.map((e: any) => e.id).filter((id: string) => [tbc.id, late.id, early.id, mid.id].includes(id));
    expect(await ids(swami)).toEqual([early.id, mid.id, late.id, tbc.id]); // by date, the undated one last
    expect(await ids(loner)).toEqual([early.id, late.id, tbc.id]); // admin events only
    expect(await ids(admin)).toEqual([early.id, late.id, tbc.id]);
    expect(late).toMatchObject({ allDay: true, by: 'ADMIN', guru: null });
    expect(tbc).toMatchObject({ startsAt: null, allDay: false });

    expect((await c.http().get('/v1/admin/events').set(auth(admin)).expect(200)).body.map((e: any) => e.id)).toEqual(expect.arrayContaining([tbc.id, late.id, early.id]));
    await c.http().delete(`/v1/admin/events/${mid.id}`).set(auth(admin)).expect(404); // a Guruswami's event is not an admin event
    for (const e of [tbc, late, early]) await c.http().delete(`/v1/admin/events/${e.id}`).set(auth(admin)).expect(200);
    expect(await ids(loner)).toEqual([]);
  });
});

describe('event pulse', () => {
  const at = (day: string) => `${day}T18:00:00+05:30`;

  it('counts interest for everyone and never shows who answered', async () => {
    const g = await makeGuru(c, admin, '9000000190', 'Pulse Guru');
    const s1 = await login(c, '9000000191', 'Keen Swami');
    const s2 = await login(c, '9000000192', 'Busy Swami');
    const out = await login(c, '9000000193', 'Outside Swami');
    for (const w of [s1, s2]) {
      const a = (await c.http().post('/v1/associations').set(auth(w)).send({ code: g.code }).expect(201)).body.id;
      await c.http().post(`/v1/guru/associations/${a}/accept`).set(auth(g)).expect(200);
    }
    const ge = (await c.http().post('/v1/guru/events').set(auth(g)).send({ title: 'Group bhajan', category: 'BHAJAN', startsAt: at('2098-05-01') }).expect(201)).body;
    const ae = (await c.http().post('/v1/admin/events').set(auth(admin)).send({ title: 'Big pooja', startsAt: at('2098-05-02') }).expect(201)).body;
    const pulse = async (w: Who, id: string) => (await c.http().get('/v1/community/events').set(auth(w)).expect(200)).body.find((e: any) => e.id === id);

    expect((await c.http().put(`/v1/community/events/${ge.id}/response`).set(auth(s1)).send({ interested: true }).expect(200)).body)
      .toEqual({ id: ge.id, interested: 1, notInterested: 0, myResponse: 'INTERESTED' });
    await c.http().put(`/v1/community/events/${ge.id}/response`).set(auth(s2)).send({ interested: false }).expect(200);
    await c.http().put(`/v1/community/events/${ge.id}/response`).set(auth(s2)).send({ interested: 'yes' }).expect(400);
    await c.http().put(`/v1/community/events/${ge.id}/response`).set(auth(out)).send({ interested: true }).expect(404); // cannot see it
    await c.http().put(`/v1/community/events/${ge.id}/response`).set(auth(g)).send({ interested: true }).expect(400); // posted it

    // Everyone who can see it sees the same counts, and their own answer.
    expect(await pulse(s2, ge.id)).toMatchObject({ interested: 1, notInterested: 1, myResponse: 'NOT_INTERESTED', own: false });
    expect(await pulse(g, ge.id)).toMatchObject({ interested: 1, notInterested: 1, myResponse: null, own: true });

    // Nobody sees who answered: there is no endpoint for names, and lists carry counts only.
    for (const w of [g, s1, admin]) await c.http().get(`/v1/community/events/${ge.id}/responses`).set(auth(w)).expect(404);
    const listed = JSON.stringify((await c.http().get('/v1/guru/events').set(auth(g))).body);
    expect(listed).not.toMatch(/Keen Swami|Busy Swami/);

    // An admin event: anyone who sees it answers, the admin who posted it does not.
    await c.http().put(`/v1/community/events/${ae.id}/response`).set(auth(out)).send({ interested: true }).expect(200);
    await c.http().put(`/v1/community/events/${ae.id}/response`).set(auth(admin)).send({ interested: true }).expect(400);
    expect((await c.http().get('/v1/admin/events').set(auth(admin))).body.find((e: any) => e.id === ae.id)).toMatchObject({ interested: 1, own: true });
    expect((await c.http().get('/v1/guru/events').set(auth(g))).body[0]).toMatchObject({ id: ge.id, interested: 1, notInterested: 1 });

    // Changing and clearing an answer.
    await c.http().put(`/v1/community/events/${ge.id}/response`).set(auth(s1)).send({ interested: false }).expect(200);
    expect((await c.http().delete(`/v1/community/events/${ge.id}/response`).set(auth(s2)).expect(200)).body).toEqual({ id: ge.id, interested: 0, notInterested: 1, myResponse: null });
    await c.http().delete(`/v1/admin/events/${ae.id}`).set(auth(admin)).expect(200);
  });
});

describe('daily content', () => {
  it('shows approved items only, and picks by festival, then date, then rotation', async () => {
    const w = await login(c, '9000000070', 'Reader');
    const t = (await c.http().get('/v1/content/today').set(auth(w)).expect(200)).body;
    expect(Object.keys(t.items)).toEqual(['SARANAM', 'THOUGHT', 'STORY', 'TATTVAM', 'BHAJAN', 'TRIVIA']);
    const all = JSON.stringify(t);
    expect(all).not.toMatch(/reviewerName|SAMPLE DATA/);
    expect(all).not.toMatch(/కొత్త శరణం \(డ్రాఫ్ట్\)/); // the draft never appears
    await c.http().get('/v1/content/today?date=2026-12-26').set(auth(w)).expect(403); // choosing a date is for admins

    const fest = (await c.http().get('/v1/content/today?date=2026-12-26').set(auth(admin)).expect(200)).body;
    expect(fest.festival).toBe('Mandala Pooja');
    expect(fest.items.SARANAM.titleEn).toBe('Mandala Pooja Saranam');
    // An item scheduled for one exact date wins on that date only.
    const sch = (await c.http().post('/v1/admin/content').set(auth(admin)).send({ category: 'SARANAM', titleEn: 'Scheduled one', textEn: 'Scheduled text.', publishFrom: '2026-12-01', onDate: '2026-12-20', source: 'Test' }).expect(201)).body;
    await c.http().post(`/v1/admin/content/${sch.id}/submit`).set(auth(admin)).expect(200);
    await c.http().post(`/v1/admin/content/${sch.id}/approve`).set(auth(admin)).send({ reviewerName: 'Test Reviewer' }).expect(200);
    const onDay = (await c.http().get('/v1/content/today?date=2026-12-20').set(auth(admin))).body.items.SARANAM.titleEn;
    const dayBefore = (await c.http().get('/v1/content/today?date=2026-12-19').set(auth(admin))).body.items.SARANAM.titleEn;
    expect(onDay).toBe('Scheduled one');
    expect(dayBefore).not.toBe('Scheduled one');
    // A festival still beats a scheduled date.
    expect((await c.http().get('/v1/content/today?date=2026-12-26').set(auth(admin))).body.items.SARANAM.titleEn).toBe('Mandala Pooja Saranam');
    const a = (await c.http().get('/v1/content/today?date=2026-12-15').set(auth(admin))).body.items.SARANAM.titleEn;
    const b = (await c.http().get('/v1/content/today?date=2026-12-16').set(auth(admin))).body.items.SARANAM.titleEn;
    expect(a).not.toBe(b); // rotation moves each day
    expect(a).not.toBe('Old saranam'); // expired items are skipped
  });

  it('requires a named reviewer and review before an item is published, and an edit cancels the review', async () => {
    const mk = await c.http().post('/v1/admin/content').set(auth(admin)).send({ category: 'THOUGHT', titleEn: 'Test thought', textEn: 'Text for review.', publishFrom: '2026-12-01' }).expect(201);
    const id = mk.body.id;
    expect(mk.body.status).toBe('DRAFT');
    await c.http().post(`/v1/admin/content/${id}/approve`).set(auth(admin)).send({ reviewerName: 'Pandit Rao', source: 'Test' }).expect(409); // not submitted
    await c.http().post(`/v1/admin/content/${id}/submit`).set(auth(admin)).expect(200);
    await c.http().post(`/v1/admin/content/${id}/approve`).set(auth(admin)).send({}).expect(400); // no reviewer
    await c.http().post(`/v1/admin/content/${id}/approve`).set(auth(admin)).send({ reviewerName: 'Pandit Rao' }).expect(400); // no source
    const ok = await c.http().post(`/v1/admin/content/${id}/approve`).set(auth(admin)).send({ reviewerName: 'Pandit Rao', source: 'Test source' }).expect(200);
    expect(ok.body).toMatchObject({ status: 'APPROVED', reviewerName: 'Pandit Rao' });
    const upd = await c.http().patch(`/v1/admin/content/${id}`).set(auth(admin)).send({ textEn: 'Changed after review.' }).expect(200);
    expect(upd.body).toMatchObject({ status: 'DRAFT', reviewerName: '' });
    const w = await login(c, '9000000071', 'Reader2');
    await c.http().post(`/v1/content/${id}/engage`).set(auth(w)).send({ kind: 'LISTEN' }).expect(404); // not live
  });

  it('counts engagement without any user id, and favourites are private', async () => {
    const w = await login(c, '9000000072', 'Saver');
    const other = await login(c, '9000000073', 'Other');
    const t = (await c.http().get('/v1/content/today').set(auth(w))).body;
    const id = t.items.SARANAM.id;
    await c.http().put(`/v1/favourites/${id}`).set(auth(w)).expect(200);
    await c.http().put(`/v1/favourites/${id}`).set(auth(w)).expect(200);
    await c.http().post(`/v1/content/${id}/engage`).set(auth(w)).send({ kind: 'LISTEN' }).expect(200);
    await c.http().post(`/v1/content/${id}/engage`).set(auth(other)).send({ kind: 'LISTEN' }).expect(200);
    await c.http().post(`/v1/content/${id}/engage`).set(auth(w)).send({ kind: 'SAVE' }).expect(400); // saves count only through Save

    expect((await c.http().get('/v1/favourites').set(auth(w))).body.map((x: any) => x.id)).toEqual([id]);
    expect((await c.http().get('/v1/favourites').set(auth(other))).body).toHaveLength(0);
    expect((await c.http().get('/v1/content/today').set(auth(w))).body.favourites).toEqual([id]);

    const eng = (await c.http().get('/v1/admin/content/engagement').set(auth(admin)).expect(200)).body.filter((e: any) => e.contentId === id);
    expect(Object.fromEntries(eng.map((e: any) => [e.kind, e.total]))).toEqual({ LISTEN: 2, SAVE: 1 }); // saved twice counts once
    expect(JSON.stringify(eng)).not.toMatch(/userId/);
    await c.http().get('/v1/admin/content/engagement').set(auth(w)).expect(403);
    const cols = await c.prisma.$queryRawUnsafe<{ column_name: string }[]>(`SELECT column_name FROM information_schema.columns WHERE table_name='ContentEngagementDaily'`);
    expect(cols.map((x) => x.column_name).sort()).toEqual(['contentId', 'count', 'day', 'kind']);

    await c.http().delete(`/v1/favourites/${id}`).set(auth(w)).expect(200);
    expect((await c.http().get('/v1/favourites').set(auth(w))).body).toHaveLength(0);
  });

  it('lets an editor change a draft’s category, and the change cancels any review', async () => {
    const id = (await c.http().post('/v1/admin/content').set(auth(admin)).send({ category: 'SARANAM', textEn: 'x', publishFrom: '2026-12-01' }).expect(201)).body.id;
    const r = await c.http().patch(`/v1/admin/content/${id}`).set(auth(admin)).send({ category: 'STORY' }).expect(200);
    expect(r.body).toMatchObject({ category: 'STORY', status: 'DRAFT' });
    await c.http().patch(`/v1/admin/content/${id}`).set(auth(admin)).send({ category: 'NOPE' }).expect(400);
  });

  it('gives admins a schedule preview', async () => {
    const s = (await c.http().get('/v1/admin/content/schedule?from=2026-12-25&days=3').set(auth(admin)).expect(200)).body;
    expect(s.map((d: any) => d.date)).toEqual(['2026-12-25', '2026-12-26', '2026-12-27']);
    expect(s[1].festival).toBe('Mandala Pooja');
  });

  it('shows the next calendar dates an admin entered, in both languages, never past ones', async () => {
    const w = await login(c, '9000000077', 'Calendar');
    await c.http().put('/v1/admin/festivals/2099-03-01').set(auth(w)).send({ name: 'Nope' }).expect(403); // only admins edit it
    await c.http().put('/v1/admin/festivals/2000-01-01').set(auth(admin)).send({ name: 'Long ago' }).expect(200);
    await c.http().put('/v1/admin/festivals/2099-02-01').set(auth(admin)).send({ name: 'Far pooja', nameTe: ' దూర పూజ ' }).expect(200);
    await c.http().put('/v1/admin/festivals/2099-01-01').set(auth(admin)).send({ name: 'Far festival' }).expect(200);

    const all = (await c.http().get('/v1/calendar/upcoming?limit=10').set(auth(w)).expect(200)).body;
    const days = all.map((f: any) => f.day);
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    expect(days).toEqual([...days].sort());
    expect(days.every((d: string) => d >= today)).toBe(true);
    expect(days).not.toContain('2000-01-01');
    expect(all.slice(-2)).toEqual([
      { day: '2099-01-01', name: 'Far festival', nameTe: '' },
      { day: '2099-02-01', name: 'Far pooja', nameTe: 'దూర పూజ' },
    ]);
    // Home asks for the default: the next three.
    expect((await c.http().get('/v1/calendar/upcoming').set(auth(w)).expect(200)).body).toEqual(all.slice(0, 3));
  });
});

describe('account deletion', () => {
  it('removes the user and their data', async () => {
    const w = await login(c, '9000000080', 'Leaver');
    await c.http().post('/v1/deeksha').set(auth(w)).send({}).expect(201);
    await c.http().put('/v1/pooja/today').set(auth(w)).send({}).expect(200);
    await c.http().delete('/v1/me').set(auth(w)).expect(200);
    await c.http().get('/v1/me').set(auth(w)).expect(401);
    expect(await c.prisma.user.count({ where: { id: w.id } })).toBe(0);
    expect(await c.prisma.deekshaRecord.count({ where: { userId: w.id } })).toBe(0);
    expect(await c.prisma.poojaDay.count({ where: { userId: w.id } })).toBe(0);
  });
});

describe('Niyamalu set by a Guru Swamy', () => {
  let guru: Who & { code: string }, linked: Who, running: Who, stranger: Who;

  beforeAll(async () => {
    guru = await makeGuru(c, admin, '9000000081', 'Rule Guru');
    linked = await login(c, '9000000082', 'Linked Swami');
    running = await login(c, '9000000083', 'Running Swami');
    stranger = await login(c, '9000000084', 'Unlinked Swami');
    for (const w of [linked, running]) {
      const a = await c.http().post('/v1/associations').set(auth(w)).send({ code: guru.code, via: 'CODE' }).expect(201);
      await c.http().post(`/v1/guru/associations/${a.body.id}/accept`).set(auth(guru)).expect(200);
    }
    await c.http().post('/v1/deeksha').set(auth(running)).send({ niyamalu: ['Own practice'] }).expect(201);
  });

  it('only a Guru Swamy sets them, cleaned up', async () => {
    await c.http().put('/v1/guru/niyamalu').set(auth(linked)).send({ items: ['x'] }).expect(403);
    const r = await c.http().put('/v1/guru/niyamalu').set(auth(guru)).send({ items: [' Cold bath ', 'cold bath', 'Bhajan at 6'] }).expect(200);
    expect(r.body.items).toEqual(['Cold bath', 'Bhajan at 6']);
    expect((await c.http().get('/v1/guru/niyamalu').set(auth(guru)).expect(200)).body.items).toEqual(['Cold bath', 'Bhajan at 6']);
  });

  it('linked Swamis see them; an unlinked Swami does not', async () => {
    const l = (await c.http().get('/v1/community/guru-niyamalu').set(auth(linked)).expect(200)).body;
    expect(l).toEqual([{ name: 'Rule Guru', code: guru.code, items: ['Cold bath', 'Bhajan at 6'] }]);
    expect((await c.http().get('/v1/community/guru-niyamalu').set(auth(stranger)).expect(200)).body).toEqual([]);
  });

  it('they are added to a Deeksha already running, and come first in a new one', async () => {
    expect((await c.http().get('/v1/deeksha').set(auth(running))).body.active.niyamalu).toEqual(['Own practice', 'Cold bath', 'Bhajan at 6']);
    const n = await c.http().post('/v1/deeksha').set(auth(linked)).send({ niyamalu: ['Sattvic food only', 'cold bath'] }).expect(201);
    expect(n.body.active.niyamalu).toEqual(['Cold bath', 'Bhajan at 6', 'Sattvic food only']);
    const s = await c.http().post('/v1/deeksha').set(auth(stranger)).send({ niyamalu: ['Sattvic food only'] }).expect(201);
    expect(s.body.active.niyamalu).toEqual(['Sattvic food only']);
  });

  it('a Swami cannot drop them from their list', async () => {
    const d = (await c.http().get('/v1/deeksha').set(auth(linked))).body.active;
    const r = await c.http().put(`/v1/deeksha/${d.id}/niyamalu`).set(auth(linked)).send({ items: ['Sattvic food only'] }).expect(200);
    expect(r.body.active.niyamalu).toEqual(['Cold bath', 'Bhajan at 6', 'Sattvic food only']);
  });
});

describe('Niyamalu list and ticks', () => {
  let swami: Who, guru: Who & { code: string }, deeksha: any;
  const DEFAULTS = ['Ushahkala Pooja', 'Sandhyakala Pooja', 'Saranu Ghosha Chanting', 'Sattvic food only'];

  beforeAll(async () => {
    swami = await login(c, '9000000071', 'Niya Swami');
    guru = await makeGuru(c, admin, '9000000072', 'Niya Guru');
  });

  it('a Swami with no Deeksha has an empty list and cannot tick anything', async () => {
    expect((await c.http().get('/v1/niyamam/today').set(auth(swami)).expect(200)).body).toMatchObject({ total: 0, done: 0, doneItems: [] });
    await c.http().put('/v1/niyamam/today').set(auth(swami)).send({ doneItems: ['Ushahkala Pooja'] }).expect(409);
  });

  it('a new Deeksha gets the starting list unless the Swami sends their own, which is cleaned up', async () => {
    const r = await c.http().post('/v1/deeksha').set(auth(swami)).send({}).expect(201);
    deeksha = r.body.active;
    expect(deeksha.niyamalu).toEqual(DEFAULTS);

    const other = await login(c, '9000000073', 'Own List');
    const o = await c.http().post('/v1/deeksha').set(auth(other)).send({ niyamalu: ['  Cold bath ', 'cold bath', '', 'Silence   hour'] }).expect(201);
    expect(o.body.active.niyamalu).toEqual(['Cold bath', 'Silence hour']);
    await c.http().post('/v1/deeksha').set(auth(await login(c, '9000000074', 'Too Long')))
      .send({ niyamalu: ['x'.repeat(81)] }).expect(400);
  });

  it('both screens read the same list and the same ticks from the server', async () => {
    const put = await c.http().put('/v1/niyamam/today').set(auth(swami)).send({ doneItems: ['Ushahkala Pooja', 'Sattvic food only'] }).expect(200);
    expect(put.body).toMatchObject({ done: 2, total: 4, doneItems: ['Ushahkala Pooja', 'Sattvic food only'] });
    const got = (await c.http().get('/v1/niyamam/today').set(auth(swami)).expect(200)).body;
    expect(got).toMatchObject({ done: 2, total: 4, doneItems: ['Ushahkala Pooja', 'Sattvic food only'] });
    expect((await c.http().get('/v1/deeksha').set(auth(swami))).body.active.niyamalu).toEqual(DEFAULTS);
  });

  it('rejects a practice that is not in the list', async () => {
    await c.http().put('/v1/niyamam/today').set(auth(swami)).send({ doneItems: ['Something else'] }).expect(400);
    await c.http().put('/v1/niyamam/today').set(auth(swami)).send({}).expect(400);
  });

  it('editing the list keeps ticks for practices that remain and updates the counts', async () => {
    const r = await c.http().put(`/v1/deeksha/${deeksha.id}/niyamalu`).set(auth(swami)).send({ items: ['Ushahkala Pooja', 'Evening bhajan', 'Reading hour'] }).expect(200);
    expect(r.body.active.niyamalu).toEqual(['Ushahkala Pooja', 'Evening bhajan', 'Reading hour']);
    expect((await c.http().get('/v1/niyamam/today').set(auth(swami))).body).toMatchObject({ done: 1, total: 3, doneItems: ['Ushahkala Pooja'] });
    await c.http().put(`/v1/deeksha/${deeksha.id}/niyamalu`).set(auth(swami)).send({ items: ['  ', ''] }).expect(400); // keep at least one
    await c.http().put(`/v1/deeksha/${deeksha.id}/niyamalu`).set(auth(swami)).send({ items: 'nope' }).expect(400);
  });

  it('only the owner can edit it, and a finished Deeksha is read only', async () => {
    const stranger = await login(c, '9000000075', 'Stranger');
    await c.http().put(`/v1/deeksha/${deeksha.id}/niyamalu`).set(auth(stranger)).send({ items: ['A'] }).expect(404);
    await c.http().post(`/v1/deeksha/${deeksha.id}/complete`).set(auth(swami)).send({}).expect(200);
    await c.http().put(`/v1/deeksha/${deeksha.id}/niyamalu`).set(auth(swami)).send({ items: ['A'] }).expect(409);
  });

  it('a Guru Swamy sees the counts the Swami chose to share, never the practice names', async () => {
    const s2 = await login(c, '9000000076', 'Sharer');
    await c.http().post('/v1/deeksha').set(auth(s2)).send({ niyamalu: ['Secret practice one', 'Secret practice two'] }).expect(201);
    const a = await c.http().post('/v1/associations').set(auth(s2)).send({ code: guru.code, via: 'CODE', share: { niyamam: true, deeksha: true } }).expect(201);
    await c.http().post(`/v1/guru/associations/${a.body.id}/accept`).set(auth(guru)).expect(200);
    await c.http().put('/v1/niyamam/today').set(auth(s2)).send({ doneItems: ['Secret practice one'] }).expect(200);
    const sum = (await c.http().get(`/v1/guru/associations/${a.body.id}/summary`).set(auth(guru)).expect(200)).body;
    expect(sum.niyamamToday).toEqual({ done: 1, total: 2 });
    expect(JSON.stringify(sum)).not.toMatch(/Secret practice/);
    await c.http().put('/v1/niyamam/today').set(auth(s2)).send({ doneItems: ['Secret practice one', 'Secret practice two'] }).expect(200);
    const n = (await c.http().get('/v1/me/notifications').set(auth(guru))).body;
    expect(n.some((x: any) => x.type === 'NIYAMAM_DONE' && /all 2 Niyamalu/.test(x.text))).toBe(true);
    expect(JSON.stringify(n)).not.toMatch(/Secret practice/);
  });

  it('older clients that send only counts still work', async () => {
    const old = await login(c, '9000000077', 'Old Client');
    await c.http().put('/v1/niyamam/today').set(auth(old)).send({ done: 2, total: 5 }).expect(200);
    await c.http().put('/v1/niyamam/today').set(auth(old)).send({ done: 6, total: 5 }).expect(400);
  });
});

describe('error messages', () => {
  const run = (err: unknown) => {
    let out: { status?: number; body?: any } = {};
    const res: any = { status: (s: number) => ((out.status = s), res), json: (b: any) => ((out.body = b), res) };
    const host: any = { switchToHttp: () => ({ getResponse: () => res }) };
    jest.spyOn(console, 'error').mockImplementation(() => {});
    new SafeErrorsFilter().catch(err, host);
    return out;
  };

  it('never sends a database or internal error to the app', () => {
    const db = run(new Error('PrismaClientKnownRequestError: Unique constraint failed on the fields: (`phone`)'));
    expect(db).toEqual({ status: HttpStatus.INTERNAL_SERVER_ERROR, body: { statusCode: 500, message: GENERIC_ERROR, friendly: false } });
    expect(run('boom').body.message).toBe(GENERIC_ERROR);
  });

  it('keeps messages written for people', () => {
    expect(run(new NotFoundException('We could not find that Guru Swamy code.')).body).toMatchObject({ statusCode: 404, message: 'We could not find that Guru Swamy code.', friendly: true });
    expect(run(new NotFoundException()).body).toMatchObject({ message: GENERIC_ERROR, friendly: false }); // Nest's bare "Not Found"
  });

  it('hides the raw "Cannot PUT /v1/..." answer for an unknown route', async () => {
    const r = await c.http().put('/v1/no-such-route').expect(404);
    expect(r.body).toMatchObject({ message: GENERIC_ERROR, friendly: false });
  });

  it('answers bad input with a plain sentence, not field names', async () => {
    const s = await login(c, '9000000099', 'Field Swami');
    const r = await c.http().put('/v1/niyamam/today').set(auth(s)).send({ doneItems: 'nope', extra: 1 }).expect(400);
    expect(r.body.message).toBe('Please check the details and try again.');
    expect(JSON.stringify(r.body)).not.toMatch(/doneItems|extra|should not exist|must be/);
  });
});

describe('progress sharing defaults', () => {
  it('starts with everything shared, and a Swami can opt out of any item', async () => {
    const g = await makeGuru(c, admin, '9000000120', 'Default Guru');
    const code = g.code;
    await c.prisma.guruProfile.update({ where: { userId: g.id }, data: { autoApprove: true } });
    const s = await login(c, '9000000121', 'Default Swami');
    const a = (await c.http().post('/v1/associations').set(auth(s)).send({ code, via: 'CODE' }).expect(201)).body;
    const row = await c.prisma.association.findUniqueOrThrow({ where: { id: a.id } });
    expect([row.shareDeeksha, row.sharePooja, row.shareNiyamam, row.shareIrumudi, row.shareHistory]).toEqual([true, true, true, true, true]);
    const off = (await c.http().patch(`/v1/associations/${a.id}/share`).set(auth(s)).send({ history: false, irumudi: false }).expect(200)).body;
    expect(off.share).toEqual({ deeksha: true, pooja: true, niyamam: true, irumudi: false, history: false });
  });

  it('keeps a choice the Swami made when joining', async () => {
    const { code } = await makeGuru(c, admin, '9000000122', 'Choice Guru');
    const s = await login(c, '9000000123', 'Choice Swami');
    const a = (await c.http().post('/v1/associations').set(auth(s)).send({ code, share: { pooja: true } }).expect(201)).body;
    const row = await c.prisma.association.findUniqueOrThrow({ where: { id: a.id } });
    expect([row.shareDeeksha, row.sharePooja, row.shareNiyamam]).toEqual([false, true, false]);
  });
});
