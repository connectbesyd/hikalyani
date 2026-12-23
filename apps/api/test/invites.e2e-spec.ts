import type { INestApplication } from '@nestjs/common';
import { getDrizzleToken } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { Database } from '../src/db/database.js';
import { events } from '../src/db/schema.js';
import { createTestApp } from './support.js';

describe('The event address and the register', () => {
  let app: INestApplication<App>;
  let host: string;
  let other: string;

  const as = (cookie: string) => ({
    get: (url: string) => request(app.getHttpServer()).get(`/api${url}`).set('Cookie', cookie),
    post: (url: string, body: object = {}) =>
      request(app.getHttpServer()).post(`/api${url}`).set('Cookie', cookie).send(body),
    patch: (url: string, body: object) =>
      request(app.getHttpServer()).patch(`/api${url}`).set('Cookie', cookie).send(body),
    delete: (url: string) => request(app.getHttpServer()).delete(`/api${url}`).set('Cookie', cookie),
  });
  const guest = () => ({ get: (url: string) => request(app.getHttpServer()).get(`/api${url}`) });
  const slugOf = (path: string) => path.replace(/^\//, '');

  /** Publishing isn't built yet (C15), so the tests set the status directly. */
  const publish = (id: string) => app.get<Database>(getDrizzleToken()).update(events).set({ status: 'published' }).where(eq(events.id, id));

  /** A wedding with Haldi, Wedding and Reception, and a message. The first function is dated when asked. */
  const newWedding = async (names: [string, string] = ['Revanth', 'Athira'], date?: string) => {
    const event = (await as(host).post('/events', { type: 'wedding', functions: ['haldi', 'wedding', 'reception'] }).expect(201)).body;
    await as(host).patch(`/events/${event.id}`, { name1: names[0], name2: names[1], message: 'Join us for all three days.' }).expect(200);
    const [haldi, wedding, reception] = event.functions.map((f: { id: string }) => f.id);
    if (date) await as(host).patch(`/events/${event.id}/functions/${haldi}`, { date }).expect(200);
    return { id: event.id as string, haldi, wedding, reception };
  };

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    host = await t.signIn('host@example.com');
    other = await t.signIn('other@example.com');
  });
  afterAll(() => app.close());

  describe('the address', () => {
    it('is made from the title and the first date, with no setup', async () => {
      const ev = await newWedding(['Revanth', 'Athira'], '2027-01-24');
      const link = (await as(host).get(`/events/${ev.id}/link`).expect(200)).body;
      expect(link).toEqual({ path: '/revanth-weds-athira-24-01-27', problem: null });
      // Asking again gives the same address.
      expect((await as(host).get(`/events/${ev.id}/link`).expect(200)).body.path).toBe(link.path);
    });

    it('waits for a date, and says so', async () => {
      const ev = await newWedding();
      const link = (await as(host).get(`/events/${ev.id}/link`).expect(200)).body;
      expect(link.path).toBeNull();
      expect(link.problem).toMatch(/date/i);
    });

    it('uses the earliest date, and ignores accents and punctuation in names', async () => {
      const ev = await newWedding(['Ánu & Joe', "D'Souza"], '2027-03-05');
      await as(host).patch(`/events/${ev.id}/functions/${ev.reception}`, { date: '2027-02-01' }).expect(200);
      expect((await as(host).get(`/events/${ev.id}/link`).expect(200)).body.path).toBe('/anu-and-joe-weds-d-souza-01-02-27');
    });

    it('follows the names and date while a draft, and numbers a clash', async () => {
      const first = await newWedding(['Same', 'Couple'], '2027-04-10');
      const second = await newWedding(['Same', 'Couple'], '2027-04-10');
      expect((await as(host).get(`/events/${first.id}/link`).expect(200)).body.path).toBe('/same-weds-couple-10-04-27');
      expect((await as(host).get(`/events/${second.id}/link`).expect(200)).body.path).toBe('/same-weds-couple-10-04-27-2');

      await as(host).patch(`/events/${first.id}/functions/${first.haldi}`, { date: '2027-04-11' }).expect(200);
      expect((await as(host).get(`/events/${first.id}/link`).expect(200)).body.path).toBe('/same-weds-couple-11-04-27');
    });

    it('stays the same once published, even if the details change', async () => {
      const ev = await newWedding(['Fixed', 'Link'], '2027-05-01');
      const path = (await as(host).get(`/events/${ev.id}/link`).expect(200)).body.path;
      await publish(ev.id);
      await as(host).patch(`/events/${ev.id}`, { name1: 'Changed' }).expect(200);
      await as(host).patch(`/events/${ev.id}/functions/${ev.haldi}`, { date: '2027-06-01' }).expect(200);
      expect((await as(host).get(`/events/${ev.id}/link`).expect(200)).body.path).toBe(path);
    });

    it('opens for guests only once published, showing every function, and the host can preview before', async () => {
      const ev = await newWedding(['Open', 'House'], '2027-07-01');
      const slug = slugOf((await as(host).get(`/events/${ev.id}/link`).expect(200)).body.path);

      await guest().get(`/invites/${slug}`).expect(404);
      await guest().get(`/invites/nothing-here-01-01-27`).expect(404); // same answer as an unpublished event
      const preview = await as(host).get(`/invites/${slug}/preview`).expect(200);
      expect(preview.body.preview).toBe(true);
      await as(other).get(`/invites/${slug}/preview`).expect(404);
      await guest().get(`/invites/${slug}/preview`).expect(401);
      await guest().get('/invites/Not_A_Slug').expect(400);

      await publish(ev.id);
      const page = await guest().get(`/invites/${slug}`).expect(200);
      expect(page.body).toMatchObject({ preview: false, event: { title: 'Open weds House', message: 'Join us for all three days.' } });
      expect(page.body.functions.map((f: { name: string }) => f.name)).toEqual(['Haldi', 'Wedding', 'Reception']);
      expect(page.body.guest).toBeUndefined();
    });

    it("is another user's to read or change: 404", async () => {
      const ev = await newWedding(['Private', 'Event'], '2027-08-01');
      await as(other).get(`/events/${ev.id}/link`).expect(404);
    });

    it('goes when the event is deleted', async () => {
      const ev = await newWedding(['Gone', 'Soon'], '2027-09-01');
      const slug = slugOf((await as(host).get(`/events/${ev.id}/link`).expect(200)).body.path);
      await publish(ev.id);
      await guest().get(`/invites/${slug}`).expect(200);
      await as(host).delete(`/events/${ev.id}`).expect(204);
      await guest().get(`/invites/${slug}`).expect(404);
    });
  });

  describe('register', () => {
    it('adds a guest with their own WhatsApp message; they get no link or functions of their own', async () => {
      const ev = await newWedding();
      const g = await as(host)
        .post(`/events/${ev.id}/guests`, {
          name: 'Thomas family',
          guestGroup: "Bride's side",
          phone: '+91 98470 12345',
          people: 4,
          message: 'Dear Thomas uncle, please come with the family.',
        })
        .expect(201);
      expect(g.body).toEqual({
        id: expect.any(String),
        name: 'Thomas family',
        message: 'Dear Thomas uncle, please come with the family.',
        guestGroup: "Bride's side",
        phone: '+91 98470 12345',
        people: 4,
        notes: null,
        invitedAt: null,
        invitedVia: null,
        createdAt: expect.any(String),
      });

      await as(host).post(`/events/${ev.id}/guests`, { name: 'X', allFunctions: false }).expect(400);
      await as(host).post(`/events/${ev.id}/guests`, { name: 'X', linkId: g.body.id }).expect(400);
      await as(host).post(`/events/${ev.id}/guests/${g.body.id}/new-address`).expect(404);
    });

    it('counts one person by default and records when and how a guest was invited', async () => {
      const ev = await newWedding();
      const g = (await as(host).post(`/events/${ev.id}/guests`, { name: 'Anu' }).expect(201)).body;
      expect(g).toMatchObject({ people: 1, invitedAt: null, invitedVia: null });

      const ticked = (await as(host).patch(`/events/${ev.id}/guests/${g.id}`, { invited: true, invitedVia: 'whatsapp' }).expect(200)).body;
      expect(ticked.invitedAt).not.toBeNull();
      expect(ticked.invitedVia).toBe('whatsapp');

      // Ticking again (e.g. changing how) keeps the first date.
      const again = (await as(host).patch(`/events/${ev.id}/guests/${g.id}`, { invited: true, invitedVia: 'in_person' }).expect(200)).body;
      expect(again.invitedAt).toBe(ticked.invitedAt);

      const unticked = (await as(host).patch(`/events/${ev.id}/guests/${g.id}`, { invited: false }).expect(200)).body;
      expect(unticked).toMatchObject({ invitedAt: null, invitedVia: null });

      await as(host).patch(`/events/${ev.id}/guests/${g.id}`, { invitedVia: 'pigeon' }).expect(400);
      await as(host).patch(`/events/${ev.id}/guests/${g.id}`, { people: 0 }).expect(400);
      await as(host).patch(`/events/${ev.id}/guests/${g.id}`, { people: 2.5 }).expect(400);
    });

    it("another user can't see or change an event's guests (404)", async () => {
      const ev = await newWedding();
      const g = (await as(host).post(`/events/${ev.id}/guests`, { name: 'Anu' }).expect(201)).body;

      await as(other).get(`/events/${ev.id}/guests`).expect(404);
      await as(other).post(`/events/${ev.id}/guests`, { name: 'Mine' }).expect(404);
      await as(other).patch(`/events/${ev.id}/guests/${g.id}`, { name: 'Hacked' }).expect(404);
      await as(other).delete(`/events/${ev.id}/guests/${g.id}`).expect(404);

      const still = await as(host).get(`/events/${ev.id}/guests`).expect(200);
      expect(still.body.guests[0].name).toBe('Anu');

      await as(host).delete(`/events/${ev.id}/guests/${g.id}`).expect(204);
      await as(host).delete(`/events/${ev.id}/guests/${g.id}`).expect(404);
    });
  });
});

describe('Preview and publish', () => {
  let app: INestApplication<App>;
  let host: string;
  let other: string;
  const http = () => request(app.getHttpServer());
  const as = (cookie: string) => ({
    get: (url: string) => http().get(`/api${url}`).set('Cookie', cookie),
    post: (url: string, body: object = {}) => http().post(`/api${url}`).set('Cookie', cookie).send(body),
    patch: (url: string, body: object) => http().patch(`/api${url}`).set('Cookie', cookie).send(body),
    delete: (url: string) => http().delete(`/api${url}`).set('Cookie', cookie),
  });

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    host = await t.signIn('publisher@example.com');
    other = await t.signIn('publisher-other@example.com');
  });
  afterAll(() => app.close());

  it('lists what is missing, refuses to publish until the required items are done, then goes live and offline', async () => {
    const ev = (await as(host).post('/events', { type: 'wedding' }).expect(201)).body;
    const state = (await as(host).get(`/events/${ev.id}/publish`).expect(200)).body;
    expect(state).toMatchObject({ status: 'draft', path: null, canPublish: false });
    const todo = (s: { checklist: { key: string; done: boolean; required: boolean }[] }) =>
      s.checklist.filter((i) => !i.done).map((i) => i.key);
    expect(todo(state)).toEqual(['names', 'date', 'venue', 'photo', 'replyBy']);
    expect(state.checklist.filter((i: { required: boolean }) => i.required).map((i: { key: string }) => i.key)).toEqual(['names', 'date']);

    const refused = await as(host).post(`/events/${ev.id}/publish`).expect(400);
    expect(refused.body.message[0]).toMatch(/Names of the couple, Date of at least one function/);
    await http().get('/api/invites/anything-01-01-27').expect(404);

    await as(host).patch(`/events/${ev.id}`, { name1: 'Revanth', name2: 'Athira' }).expect(200);
    await as(host).patch(`/events/${ev.id}/functions/${ev.functions[0].id}`, { date: '2027-01-24' }).expect(200);
    const ready = (await as(host).get(`/events/${ev.id}/publish`).expect(200)).body;
    expect(ready).toMatchObject({ status: 'draft', path: '/revanth-weds-athira-24-01-27', canPublish: true });
    expect(todo(ready)).toEqual(['venue', 'photo', 'replyBy']);

    // Only the host can see the draft; guests can't.
    await http().get('/api/invites/revanth-weds-athira-24-01-27').expect(404);
    await as(host).get('/invites/revanth-weds-athira-24-01-27/preview').expect(200);

    const live = (await as(host).post(`/events/${ev.id}/publish`).expect(200)).body;
    expect(live).toMatchObject({ status: 'published', path: '/revanth-weds-athira-24-01-27' });
    expect((await as(host).get(`/events/${ev.id}`).expect(200)).body.status).toBe('published');
    await http().get('/api/invites/revanth-weds-athira-24-01-27').expect(200);
    // Publishing again changes nothing.
    await as(host).post(`/events/${ev.id}/publish`).expect(200);

    const off = (await as(host).delete(`/events/${ev.id}/publish`).expect(200)).body;
    expect(off).toMatchObject({ status: 'draft', path: '/revanth-weds-athira-24-01-27' });
    await http().get('/api/invites/revanth-weds-athira-24-01-27').expect(404);
  });

  it("is the host's alone: another user gets 404, a visitor 401", async () => {
    const ev = (await as(host).post('/events', { type: 'housewarming' }).expect(201)).body;
    await as(other).get(`/events/${ev.id}/publish`).expect(404);
    await as(other).post(`/events/${ev.id}/publish`).expect(404);
    await as(other).delete(`/events/${ev.id}/publish`).expect(404);
    await http().post(`/api/events/${ev.id}/publish`).expect(401);
    expect((await as(host).get(`/events/${ev.id}`).expect(200)).body.status).toBe('draft');
  });
});
