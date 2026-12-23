import type { INestApplication } from '@nestjs/common';
import { getDrizzleToken } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { Database } from '../src/db/database.js';
import { events } from '../src/db/schema.js';
import { createTestApp } from './support.js';

describe('G: wishes and the wishes wall', () => {
  let app: INestApplication<App>;
  let host: string;
  let cohost: string;
  let stranger: string;
  const http = () => request(app.getHttpServer());
  const as = (cookie: string) => ({
    get: (url: string) => http().get(`/api${url}`).set('Cookie', cookie),
    post: (url: string, body: object = {}) => http().post(`/api${url}`).set('Cookie', cookie).send(body),
    patch: (url: string, body: object) => http().patch(`/api${url}`).set('Cookie', cookie).send(body),
    delete: (url: string) => http().delete(`/api${url}`).set('Cookie', cookie),
  });
  const wish = (slug: string, body: object) => http().post(`/api/invites/${slug}/wishes`).send(body);
  const wall = async (slug: string) => (await http().get(`/api/invites/${slug}`).expect(200)).body.wishes;

  /** A wedding with a date and its address; published unless told otherwise. */
  const setup = async (publish = true) => {
    const ev = (await as(host).post('/events', { type: 'wedding' }).expect(201)).body;
    await as(host).patch(`/events/${ev.id}/functions/${ev.functions[0].id}`, { date: '2027-01-24' }).expect(200);
    const slug = (await as(host).get(`/events/${ev.id}/link`).expect(200)).body.path.slice(1);
    if (publish) await app.get<Database>(getDrizzleToken()).update(events).set({ status: 'published' }).where(eq(events.id, ev.id));
    return { id: ev.id as string, slug };
  };

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    host = await t.signIn('wishes-host@gmail.com');
    cohost = await t.signIn('wishes-cohost@gmail.com');
    stranger = await t.signIn('wishes-stranger@gmail.com');
  });
  afterAll(() => app.close());

  it('holds a wish for review, shows it on the wall once approved, and takes it off again', async () => {
    const { id, slug } = await setup();
    await wish(slug, { name: 'Anu Thomas', message: 'God bless you both!' }).expect(201);
    await wish(slug, { name: 'Biju', message: 'Congratulations!' }).expect(201);

    // Nothing is public until the host approves.
    expect(await wall(slug)).toEqual([]);
    const list = (await as(host).get(`/events/${id}/wishes`).expect(200)).body;
    expect(list.counts).toEqual({ pending: 2, approved: 0 });
    expect(list.wishes.map((w: { name: string; approved: boolean }) => [w.name, w.approved])).toEqual([
      ['Biju', false],
      ['Anu Thomas', false],
    ]);

    const anu = list.wishes.find((w: { name: string }) => w.name === 'Anu Thomas');
    const approved = (await as(host).patch(`/events/${id}/wishes/${anu.id}`, { approved: true }).expect(200)).body;
    expect(approved).toMatchObject({ name: 'Anu Thomas', approved: true });
    expect(await wall(slug)).toEqual([{ name: 'Anu Thomas', message: 'God bless you both!', at: expect.any(String) }]);

    // Approved wishes sort after waiting ones; counts follow.
    const after = (await as(host).get(`/events/${id}/wishes`).expect(200)).body;
    expect(after.counts).toEqual({ pending: 1, approved: 1 });
    expect(after.wishes[0].name).toBe('Biju');

    await as(host).patch(`/events/${id}/wishes/${anu.id}`, { approved: false }).expect(200);
    expect(await wall(slug)).toEqual([]);

    await as(host).patch(`/events/${id}/wishes/${anu.id}`, { approved: true }).expect(200);
    await as(host).delete(`/events/${id}/wishes/${anu.id}`).expect(204);
    expect(await wall(slug)).toEqual([]);
    await as(host).delete(`/events/${id}/wishes/${anu.id}`).expect(404);
  });

  it('shows the newest approved wish first', async () => {
    const { id, slug } = await setup();
    for (const name of ['First', 'Second', 'Third']) await wish(slug, { name, message: `From ${name}` }).expect(201);
    const { wishes } = (await as(host).get(`/events/${id}/wishes`).expect(200)).body;
    for (const w of wishes) await as(host).patch(`/events/${id}/wishes/${w.id}`, { approved: true }).expect(200);
    expect((await wall(slug)).map((w: { name: string }) => w.name)).toEqual(['Third', 'Second', 'First']);
  });

  it('checks the wish, and turns away links, bots and extra fields', async () => {
    const { id, slug } = await setup();
    const msg = (message: string) => wish(slug, { name: 'Anu', message });
    await wish(slug, { name: '  ', message: 'Hi' }).expect(400);
    await msg('   ').expect(400);
    await msg('x'.repeat(501)).expect(400);
    await wish(slug, { name: 'x'.repeat(81), message: 'Hi' }).expect(400);
    for (const spam of ['Visit https://spam.example', 'see www.spam.example', 'buy at spam.com now']) {
      const res = await msg(spam).expect(400);
      expect(res.body.message).toEqual(['message: Please leave out web links']);
    }
    await wish(slug, { name: 'Anu', message: 'Hi', status: 'approved' }).expect(400);
    await msg('x'.repeat(500)).expect(201);

    // A bot filled the hidden field: told it worked, nothing kept.
    await wish(slug, { name: 'Bot', message: 'Hello', website: 'http://spam.example' }).expect(201);
    expect((await as(host).get(`/events/${id}/wishes`).expect(200)).body.wishes.map((w: { name: string }) => w.name)).toEqual(['Anu']);
  });

  it('takes no wishes before publishing, or when the host hides wishes', async () => {
    const draft = await setup(false);
    await wish(draft.slug, { name: 'Anu', message: 'Hi' }).expect(404);

    const { id, slug } = await setup();
    await wish(slug, { name: 'Anu', message: 'Hi' }).expect(201);
    const [w] = (await as(host).get(`/events/${id}/wishes`).expect(200)).body.wishes;
    await as(host).patch(`/events/${id}/wishes/${w.id}`, { approved: true }).expect(200);
    expect(await wall(slug)).toHaveLength(1);

    // "Show wishes" off on the Theme step: no wall, and no new wishes.
    await as(host).patch(`/events/${id}`, { showWishes: false }).expect(200);
    expect(await wall(slug)).toEqual([]);
    await wish(slug, { name: 'Late', message: 'Hi' }).expect(404);
    await as(host).patch(`/events/${id}`, { showWishes: true }).expect(200);
    expect(await wall(slug)).toHaveLength(1);
  });

  it('is for the host and a co-host alone to review', async () => {
    const { id, slug } = await setup();
    await wish(slug, { name: 'Anu', message: 'Hi' }).expect(201);
    const [w] = (await as(host).get(`/events/${id}/wishes`).expect(200)).body.wishes;

    await as(stranger).get(`/events/${id}/wishes`).expect(404);
    await as(stranger).patch(`/events/${id}/wishes/${w.id}`, { approved: true }).expect(404);
    await as(stranger).delete(`/events/${id}/wishes/${w.id}`).expect(404);
    await http().get(`/api/events/${id}/wishes`).expect(401);
    await as(host).patch(`/events/${id}/wishes/${w.id}`, { approved: 'yes' }).expect(400);
    expect(await wall(slug)).toEqual([]);

    await as(host).post(`/events/${id}/cohosts`, { email: 'wishes-cohost@gmail.com' }).expect(201);
    await as(cohost).patch(`/events/${id}/wishes/${w.id}`, { approved: true }).expect(200);
    expect(await wall(slug)).toHaveLength(1);
  });

  it('goes with the event', async () => {
    const { id, slug } = await setup();
    await wish(slug, { name: 'Anu', message: 'Hi' }).expect(201);
    await as(host).delete(`/events/${id}`).expect(204);
    await wish(slug, { name: 'Anu', message: 'Hi' }).expect(404);
  });
});
