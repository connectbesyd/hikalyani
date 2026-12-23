import type { INestApplication } from '@nestjs/common';
import { getDrizzleToken } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { Database } from '../src/db/database.js';
import { events } from '../src/db/schema.js';
import { createTestApp } from './support.js';

describe('D4: guest replies', () => {
  let app: INestApplication<App>;
  let host: string;
  let other: string;
  const http = () => request(app.getHttpServer());
  const as = (cookie: string) => ({
    get: (url: string) => http().get(`/api${url}`).set('Cookie', cookie),
    patch: (url: string, body: object) => http().patch(`/api${url}`).set('Cookie', cookie).send(body),
    post: (url: string, body: object = {}) => http().post(`/api${url}`).set('Cookie', cookie).send(body),
    delete: (url: string) => http().delete(`/api${url}`).set('Cookie', cookie),
  });
  const reply = (path: string, body: object) => http().post(`/api/invites/${path.replace(/^\//, '')}/replies`).send(body);
  const publish = (id: string) => app.get<Database>(getDrizzleToken()).update(events).set({ status: 'published' }).where(eq(events.id, id));

  /** A published wedding with its address. */
  const setup = async () => {
    const ev = (await as(host).post('/events', { type: 'wedding' }).expect(201)).body;
    await as(host).patch(`/events/${ev.id}/functions/${ev.functions[0].id}`, { date: '2027-01-24' }).expect(200);
    const link = (await as(host).get(`/events/${ev.id}/link`).expect(200)).body;
    await publish(ev.id);
    return { id: ev.id as string, link };
  };

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    host = await t.signIn('replies-host@example.com');
    other = await t.signIn('replies-other@example.com');
  });
  afterAll(() => app.close());

  it('collects a reply per guest through the address, with counts for the host', async () => {
    const { id, link } = await setup();
    await reply(link.path, { name: 'Anu', attending: true, meal: 'veg' }).expect(201);
    await reply(link.path, { name: 'Biju', attending: true, meal: 'non_veg' }).expect(201);
    const no = await reply(link.path, { name: 'Celin', attending: false, meal: 'veg' }).expect(201);
    expect(no.body).toMatchObject({ name: 'Celin', attending: false, meal: null });

    const list = await as(host).get(`/events/${id}/replies`).expect(200);
    expect(list.body.counts).toEqual({ replies: 3, attending: 2, notAttending: 1, people: 2, adults: 2, children: 0, veg: 1, nonVeg: 1 });
    expect(list.body.replies.map((r: { name: string }) => r.name)).toEqual(['Celin', 'Biju', 'Anu']);
  });

  it('replaces a reply sent again from the same browser, so a family is never counted twice', async () => {
    const { id, link } = await setup();
    const key = 'a1b2c3d4-e5f6-4789-a0b1-c2d3e4f5a6b7';
    await reply(link.path, { name: 'Thomas family', attending: true, meal: 'veg', adults: 2, children: 1, replyKey: key }).expect(201);
    // They change their mind: the same browser sends again.
    const again = await reply(link.path, { name: 'Thomas family', attending: true, meal: 'non_veg', adults: 3, children: 0, replyKey: key }).expect(201);
    expect(again.body).toMatchObject({ adults: 3, children: 0, meal: 'non_veg' });
    // And later says they cannot come after all.
    await reply(link.path, { name: 'Thomas family', attending: false, replyKey: key }).expect(201);
    let list = (await as(host).get(`/events/${id}/replies`).expect(200)).body;
    expect(list.replies).toHaveLength(1);
    expect(list.counts).toMatchObject({ replies: 1, attending: 0, notAttending: 1, people: 0 });
    // Someone else (another key) is a different reply, and the key is never shown.
    await reply(link.path, { name: 'Biju', attending: true, meal: 'veg', replyKey: 'zzzzzzzz-1111-4222-8333-444444444444' }).expect(201);
    list = (await as(host).get(`/events/${id}/replies`).expect(200)).body;
    expect(list.replies).toHaveLength(2);
    expect(JSON.stringify(list)).not.toContain('a1b2c3d4');
    // The same key at another event is another reply.
    const second = await setup();
    await reply(second.link.path, { name: 'Thomas family', attending: true, meal: 'veg', replyKey: key }).expect(201);
    expect((await as(host).get(`/events/${second.id}/replies`).expect(200)).body.replies).toHaveLength(1);
    await reply(link.path, { name: 'x', attending: true, meal: 'veg', replyKey: 'short' }).expect(400);
  });

  it('counts how many are coming: adults and children, and people per food choice', async () => {
    const { id, link } = await setup();
    // One adult by default.
    const plain = await reply(link.path, { name: 'Anu', attending: true, meal: 'veg' }).expect(201);
    expect(plain.body).toMatchObject({ adults: 1, children: 0 });
    await reply(link.path, { name: 'Thomas family', attending: true, meal: 'non_veg', adults: 2, children: 3 }).expect(201);
    // Not coming: nobody is counted, whatever was sent.
    const no = await reply(link.path, { name: 'Celin', attending: false, adults: 4, children: 1 }).expect(201);
    expect(no.body).toMatchObject({ adults: 0, children: 0, meal: null });

    const list = (await as(host).get(`/events/${id}/replies`).expect(200)).body;
    expect(list.counts).toEqual({ replies: 3, attending: 2, notAttending: 1, people: 6, adults: 3, children: 3, veg: 1, nonVeg: 5 });
    expect(list.replies.find((r: { name: string }) => r.name === 'Thomas family')).toMatchObject({ adults: 2, children: 3 });

    for (const bad of [{ adults: 0 }, { adults: 21 }, { children: -1 }, { adults: 1.5 }, { children: '2' }]) {
      await reply(link.path, { name: 'X', attending: true, meal: 'veg', ...bad }).expect(400);
    }
  });

  it('checks the answers', async () => {
    const { link } = await setup();
    const noMeal = await reply(link.path, { name: 'Anu', attending: true }).expect(400);
    expect(noMeal.body.message).toEqual(['meal: Please choose Veg or Non-veg']);
    await reply(link.path, { name: '  ', attending: true, meal: 'veg' }).expect(400);
    await reply(link.path, { name: 'Anu', attending: 'yes' }).expect(400);
    await reply(link.path, { name: 'Anu', attending: true, meal: 'fish' }).expect(400);
    await reply(link.path, { name: 'Anu', attending: true, meal: 'veg', eventId: 'x' }).expect(400);
  });

  it('answers a bot as if saved, but keeps nothing', async () => {
    const { id, link } = await setup();
    await reply(link.path, { name: 'Buy now', attending: true, meal: 'veg', website: 'http://spam.example' }).expect(201);
    expect((await as(host).get(`/events/${id}/replies`).expect(200)).body.replies).toEqual([]);
  });

  it('takes no replies before publishing', async () => {
    const ev = (await as(host).post('/events', { type: 'wedding' }).expect(201)).body;
    await as(host).patch(`/events/${ev.id}/functions/${ev.functions[0].id}`, { date: '2027-01-24' }).expect(200);
    const link = (await as(host).get(`/events/${ev.id}/link`).expect(200)).body;
    await reply(link.path, { name: 'Anu', attending: false }).expect(404);
  });

  it('lets the host add and fix a reply, and warns about the same name twice', async () => {
    const { id, link } = await setup();
    await reply(link.path, { name: 'Anu Thomas', attending: true, meal: 'veg' }).expect(201);

    const added = await as(host).post(`/events/${id}/replies`, { name: ' anu  thomas ', attending: false, meal: 'veg' }).expect(201);
    // Not coming: no food choice is kept.
    expect(added.body).toMatchObject({ name: 'anu  thomas', attending: false, meal: null, duplicate: true });
    await as(host).post(`/events/${id}/replies`, { name: 'Biju', attending: true }).expect(400);
    await as(host).post(`/events/${id}/replies`, { name: 'Biju', attending: true, meal: 'veg', extra: 1 }).expect(400);

    const list = (await as(host).get(`/events/${id}/replies`).expect(200)).body;
    expect(list.replies.map((r: { duplicate: boolean }) => r.duplicate)).toEqual([true, true]);

    // Fixing the name clears the warning; coming needs a food choice.
    const fixed = await as(host).patch(`/events/${id}/replies/${added.body.id}`, { name: 'Anu Joseph' }).expect(200);
    expect(fixed.body).toMatchObject({ name: 'Anu Joseph', duplicate: false });
    await as(host).patch(`/events/${id}/replies/${added.body.id}`, { attending: true }).expect(400);
    const coming = await as(host).patch(`/events/${id}/replies/${added.body.id}`, { attending: true, meal: 'non_veg' }).expect(200);
    expect(coming.body).toMatchObject({ attending: true, meal: 'non_veg', adults: 1, children: 0 });
    const party = await as(host).patch(`/events/${id}/replies/${added.body.id}`, { adults: 2, children: 2 }).expect(200);
    expect(party.body).toMatchObject({ adults: 2, children: 2 });
    const byHand = await as(host).post(`/events/${id}/replies`, { name: 'Dev', attending: true, meal: 'veg', adults: 3, children: 1 }).expect(201);
    expect(byHand.body).toMatchObject({ adults: 3, children: 1 });
    await as(host).delete(`/events/${id}/replies/${byHand.body.id}`).expect(204);
    const off = await as(host).patch(`/events/${id}/replies/${added.body.id}`, { attending: false }).expect(200);
    expect(off.body).toMatchObject({ attending: false, meal: null, adults: 0, children: 0 });

    expect((await as(host).get(`/events/${id}/replies`).expect(200)).body.counts).toMatchObject({ replies: 2, attending: 1, notAttending: 1 });
    await as(host).patch(`/events/${id}/replies/00000000-0000-4000-8000-000000000000`, { name: 'x' }).expect(404);
  });

  it('exports the replies as a spreadsheet that cannot run formulas', async () => {
    const { id, link } = await setup();
    await reply(link.path, { name: 'Anu, "the" Thomas', attending: true, meal: 'veg' }).expect(201);
    await reply(link.path, { name: '=HYPERLINK("http://evil.example")', attending: false }).expect(201);

    const res = await as(host).get(`/events/${id}/replies/export.csv`).expect(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toBe('attachment; filename="replies.csv"');
    const today = new Date().toISOString().slice(0, 10);
    expect(res.text).toBe(
      '\uFEFF"Name","Coming","Adults","Children","Food","Replied on"\r\n' +
        `"Anu, ""the"" Thomas","Yes","1","0","Veg","${today}"\r\n` +
        `"'=HYPERLINK(""http://evil.example"")","No","0","0","","${today}"\r\n`,
    );
  });

  it('keeps edit, add and export for the host alone', async () => {
    const { id, link } = await setup();
    await reply(link.path, { name: 'Anu', attending: false }).expect(201);
    const [r] = (await as(host).get(`/events/${id}/replies`).expect(200)).body.replies;
    await as(other).post(`/events/${id}/replies`, { name: 'X', attending: false }).expect(404);
    await as(other).patch(`/events/${id}/replies/${r.id}`, { name: 'Hacked' }).expect(404);
    await as(other).get(`/events/${id}/replies/export.csv`).expect(404);
    await http().get(`/api/events/${id}/replies/export.csv`).expect(401);
    expect((await as(host).get(`/events/${id}/replies`).expect(200)).body.replies[0].name).toBe('Anu');
  });

  it("only the host can see or delete replies", async () => {
    const { id, link } = await setup();
    await reply(link.path, { name: 'Anu', attending: false }).expect(201);
    const [r] = (await as(host).get(`/events/${id}/replies`).expect(200)).body.replies;
    await as(other).get(`/events/${id}/replies`).expect(404);
    await as(other).delete(`/events/${id}/replies/${r.id}`).expect(404);
    await http().get(`/api/events/${id}/replies`).expect(401);
    await as(host).delete(`/events/${id}/replies/${r.id}`).expect(204);
    expect((await as(host).get(`/events/${id}/replies`).expect(200)).body.counts.replies).toBe(0);
  });
});

describe('E1: the dashboard counts', () => {
  let app: INestApplication<App>;
  let host: string;
  let other: string;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    host = await t.signIn('counts-host@example.com');
    other = await t.signIn('counts-other@example.com');
  });
  afterAll(() => app.close());

  it("counts each event's replies and register, and nobody else's", async () => {
    const send = (method: 'get' | 'post' | 'patch', url: string, cookie: string, body?: object) =>
      http()[method](`/api${url}`).set('Cookie', cookie).send(body);
    const ev = (await send('post', '/events', host, { type: 'wedding' })).body;
    await send('patch', `/events/${ev.id}/functions/${ev.functions[0].id}`, host, { date: '2027-01-24' });
    const link = (await send('get', `/events/${ev.id}/link`, host)).body;
    await app.get<Database>(getDrizzleToken()).update(events).set({ status: 'published' }).where(eq(events.id, ev.id));
    const reply = (body: object) => http().post(`/api/invites${link.path}/replies`).send(body);
    await reply({ name: 'A', attending: true, meal: 'veg' }).expect(201);
    await reply({ name: 'B', attending: true, meal: 'non_veg' }).expect(201);
    await reply({ name: 'C', attending: true, meal: 'veg' }).expect(201);
    await reply({ name: 'D', attending: false }).expect(201);
    const g = (await send('post', `/events/${ev.id}/guests`, host, { name: 'Thomas family', people: 4 })).body;
    await send('post', `/events/${ev.id}/guests`, host, { name: 'Anu' });
    await send('patch', `/events/${ev.id}/guests/${g.id}`, host, { invited: true });

    const mine = (await send('get', '/events', host)).body.events.find((e: { id: string }) => e.id === ev.id);
    expect(mine.counts).toEqual({ replies: 4, attending: 3, notAttending: 1, peopleComing: 3, veg: 2, nonVeg: 1, guests: 2, people: 5, invited: 1, tasksDue: 0 });
    // The single event view carries none of it, and another host sees none of these events.
    expect((await send('get', `/events/${ev.id}`, host)).body.counts).toBeUndefined();
    expect((await send('get', '/events', other)).body.events).toEqual([]);
  });
});
