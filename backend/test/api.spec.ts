import { auth, boot, Ctx, login, makeAdmin, makeGuru, seed, Who } from './helpers';
import { loadConfig } from '../src/common/config';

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

  it('keeps Swamis out of admin and Guruswami routes', async () => {
    const w = await login(c, '9000000013', 'Kiran');
    await c.http().get('/v1/admin/applications').set(auth(w)).expect(403);
    await c.http().get('/v1/guru/associations').set(auth(w)).expect(403);
    await c.http().get('/v1/guru/notifications').set(auth(w)).expect(403);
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

describe('Guruswami verification', () => {
  it('needs the minimum pilgrimages, then admin approval makes the role', async () => {
    const w = await login(c, '9000000020', 'Venkat');
    const body = { fullName: 'Venkat', location: 'Eluru', deekshaCount: 10, pilgrimageCount: 5, experience: 'Guides a small group at the temple.' };
    await c.http().post('/v1/guru/applications').set(auth(w)).send(body).expect(400);
    await c.http().post('/v1/guru/applications').set(auth(w)).send({ ...body, pilgrimageCount: 19 }).expect(201);
    await c.http().post('/v1/guru/applications').set(auth(w)).send({ ...body, pilgrimageCount: 19 }).expect(409);
    expect((await c.http().get('/v1/me').set(auth(w))).body.role).toBe('SWAMI'); // applying changes nothing

    const a = (await c.http().get('/v1/admin/applications?status=SUBMITTED').set(auth(admin))).body.find((x: any) => x.fullName === 'Venkat');
    expect(a.phone).toBe('+919000000020'); // admin sees contact details
    await c.http().post(`/v1/admin/applications/${a.id}/decision`).set(auth(w)).send({ decision: 'APPROVE' }).expect(403);
    await c.http().post(`/v1/admin/applications/${a.id}/decision`).set(auth(admin)).send({ decision: 'REJECT' }).expect(400); // needs a reason
    const ok = await c.http().post(`/v1/admin/applications/${a.id}/decision`).set(auth(admin)).send({ decision: 'APPROVE' }).expect(200);
    expect(ok.body.code).toMatch(/^AYY-[A-HJKMNP-Z2-9]{6}$/);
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

describe('Deeksha and per-Deeksha Guruswami tags', () => {
  it('keeps a different tag on each Deeksha and allows a change inside one', async () => {
    const guruA = await makeGuru(c, admin, '9000000030', 'Ramesh Swami');
    const guruB = await makeGuru(c, admin, '9000000031', 'Narayana Swami');
    const w = await login(c, '9000000032', 'Ravi Teja');
    await c.http().patch('/v1/me').set(auth(w)).send({ priorDeekshas: 1 }).expect(200);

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

    await c.http().delete(`/v1/deeksha/${d2.id}/guru-tag`).set(auth(w)).expect(200);
    expect((await c.http().get('/v1/deeksha').set(auth(w))).body.active.guruTags[0].to).not.toBeNull();
  });

  it('a tag is a label only and gives the Guruswami no access', async () => {
    const g = await makeGuru(c, admin, '9000000033', 'Tagged Guru');
    const w = await login(c, '9000000034', 'Tagger');
    const d = (await c.http().post('/v1/deeksha').set(auth(w)).send({}).expect(201)).body.active;
    await c.http().post(`/v1/deeksha/${d.id}/guru-tag`).set(auth(w)).send({ guruCode: g.code }).expect(201);
    expect((await c.http().get('/v1/guru/associations').set(auth(g))).body).toHaveLength(0);
    const n = await c.http().get('/v1/guru/notifications').set(auth(g)).expect(200);
    expect(n.body).toHaveLength(0);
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

describe('links between Swami and Guruswami, sharing and notifications', () => {
  let guru: Awaited<ReturnType<typeof makeGuru>>;
  let swami: Who;
  let assoc: string;

  beforeAll(async () => {
    guru = await makeGuru(c, admin, '9000000040', 'Satya Swami');
    swami = await login(c, '9000000041', 'Mani Kanta');
    await c.http().post('/v1/deeksha').set(auth(swami)).send({}).expect(201);
  });

  it('a code only finds a Guruswami and never grants access', async () => {
    const found = await c.http().get('/v1/gurus/lookup?code=' + guru.code.toLowerCase()).set(auth(swami)).expect(200);
    expect(found.body).toMatchObject({ code: guru.code, name: 'Satya Swami' });
    expect(JSON.stringify(found.body)).not.toMatch(/phone|9000000040|lat|lon/i);
    await c.http().get('/v1/gurus/lookup?code=AYY-ZZZZZZ').set(auth(swami)).expect(404);
    await c.http().get('/v1/gurus/lookup?code=' + guru.code).set(auth(guru)).expect(403); // a Guruswami does not look up Guruswamis
  });

  it('a request starts pending, shows the Guruswami only a name and city, and exposes nothing else', async () => {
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
    const n = (await c.http().get('/v1/guru/notifications').set(auth(guru))).body;
    expect(n[0].text).toBe('Mani Kanta asked to join you');
  });

  it('only the named Guruswami can accept, and a Swami cannot approve themself', async () => {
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
    await c.http().put('/v1/pooja/today').set(auth(swami)).send({}).expect(200); // again: no second notification
    await c.http().put('/v1/niyamam/today').set(auth(swami)).send({ done: 5, total: 5 }).expect(200); // not shared: silent
    const n = (await c.http().get('/v1/guru/notifications').set(auth(guru))).body;
    expect(n.filter((x: any) => x.type === 'POOJA_DONE')).toHaveLength(1);
    expect(n.filter((x: any) => x.type === 'NIYAMAM_DONE')).toHaveLength(0);
    expect((await c.http().get(`/v1/guru/associations/${assoc}/summary`).set(auth(guru))).body.poojaToday).toBe(true);
  });

  it('the Swami can add and withdraw sharing at any time', async () => {
    await c.http().patch(`/v1/associations/${assoc}/share`).set(auth(swami)).send({ deeksha: true, niyamam: true }).expect(200);
    const s = (await c.http().get(`/v1/guru/associations/${assoc}/summary`).set(auth(guru))).body;
    expect(s.deeksha).toMatchObject({ number: 1, dayNumber: 1 });
    await c.http().put('/v1/niyamam/today').set(auth(swami)).send({ done: 3, total: 5 }).expect(200);
    await c.http().put('/v1/niyamam/today').set(auth(swami)).send({ done: 5, total: 5 }).expect(200);
    expect((await c.http().get('/v1/guru/notifications').set(auth(guru))).body.some((x: any) => x.type === 'NIYAMAM_DONE')).toBe(true);

    await c.http().patch(`/v1/associations/${assoc}/share`).set(auth(swami)).send({ pooja: false, deeksha: false }).expect(200);
    const s2 = (await c.http().get(`/v1/guru/associations/${assoc}/summary`).set(auth(guru))).body;
    expect(s2.poojaToday).toBeUndefined();
    expect(s2.deeksha).toBeUndefined();
  });

  it('respects the Guruswami’s notification switches', async () => {
    await c.http().patch('/v1/guru/profile').set(auth(guru)).send({ notifyNiyamam: false }).expect(200);
    await c.http().put('/v1/niyamam/today').set(auth(swami)).send({ done: 1, total: 5 }).expect(200);
    const before = (await c.http().get('/v1/guru/notifications').set(auth(guru))).body.length;
    await c.http().put('/v1/niyamam/today').set(auth(swami)).send({ done: 5, total: 5 }).expect(200);
    expect((await c.http().get('/v1/guru/notifications').set(auth(guru))).body.length).toBe(before);
    await c.http().post('/v1/guru/notifications/read').set(auth(guru)).expect(200);
    expect((await c.http().get('/v1/guru/notifications').set(auth(guru))).body.every((x: any) => x.read)).toBe(true);
  });

  it('ending the link removes all access and clears sharing', async () => {
    await c.http().delete(`/v1/associations/${assoc}`).set(auth(swami)).expect(200);
    await c.http().get(`/v1/guru/associations/${assoc}/summary`).set(auth(guru)).expect(404);
    expect((await c.http().get('/v1/associations').set(auth(swami))).body).toHaveLength(0);
    const row = await c.prisma.association.findUnique({ where: { id: assoc } });
    expect([row!.status, row!.sharePooja, row!.shareDeeksha]).toEqual(['ENDED', false, false]);
  });

  it('a Guruswami cannot join a Guruswami', async () => {
    const g2 = await makeGuru(c, admin, '9000000043', 'Another Guru');
    await c.http().post('/v1/associations').set(auth(g2)).send({ code: guru.code }).expect(403);
  });
});

describe('nearby Guruswami search', () => {
  it('lists only opted-in, active Guruswamis, with rounded distance and no exact location', async () => {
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
    await c.http().patch('/v1/guru/profile').set(auth(g2)).send({ placeId: guntur.id }).expect(200); // has a place, did not opt in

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
  it('shows a Guruswami’s events only to Swamis with an active link', async () => {
    const g = await makeGuru(c, admin, '9000000090', 'Event Guru');
    const linked = await login(c, '9000000091', 'Linked Swami');
    const stranger = await login(c, '9000000092', 'Stranger Swami');
    await c.http().post('/v1/guru/events').set(auth(linked)).send({ title: 'Nope' }).expect(403);
    const ev = (await c.http().post('/v1/guru/events').set(auth(g)).send({ title: 'Monthly pooja', when: 'Sat 19 Dec, 6 PM', venue: 'Sri Ayyappa Temple' }).expect(201)).body;
    const a = (await c.http().post('/v1/associations').set(auth(linked)).send({ code: g.code }).expect(201)).body.id;
    expect((await c.http().get('/v1/community/events').set(auth(linked))).body).toHaveLength(0); // pending: nothing yet
    await c.http().post(`/v1/guru/associations/${a}/accept`).set(auth(g)).expect(200);
    expect((await c.http().get('/v1/community/events').set(auth(linked))).body).toEqual([{ id: ev.id, title: 'Monthly pooja', when: 'Sat 19 Dec, 6 PM', venue: 'Sri Ayyappa Temple', guru: 'Event Guru' }]);
    expect((await c.http().get('/v1/community/events').set(auth(stranger))).body).toHaveLength(0);
    const other = await makeGuru(c, admin, '9000000093', 'Other Event Guru');
    await c.http().delete(`/v1/guru/events/${ev.id}`).set(auth(other)).expect(404); // not theirs
    await c.http().delete(`/v1/guru/events/${ev.id}`).set(auth(g)).expect(200);
    expect((await c.http().get('/v1/community/events').set(auth(linked))).body).toHaveLength(0);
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
