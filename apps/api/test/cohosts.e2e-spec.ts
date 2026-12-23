import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createTestApp } from './support.js';

describe('E10: co-hosts', () => {
  let app: INestApplication<App>;
  let signInLater: () => Promise<string>;
  let owner: string;
  let cohost: string;
  let stranger: string;
  const http = () => request(app.getHttpServer());
  const as = (cookie: string) => ({
    get: (url: string) => http().get(`/api${url}`).set('Cookie', cookie),
    post: (url: string, body: object = {}) => http().post(`/api${url}`).set('Cookie', cookie).send(body),
    patch: (url: string, body: object) => http().patch(`/api${url}`).set('Cookie', cookie).send(body),
    delete: (url: string) => http().delete(`/api${url}`).set('Cookie', cookie),
  });
  const newEvent = async () => (await as(owner).post('/events', { type: 'wedding' }).expect(201)).body;

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    owner = await t.signIn('owner@gmail.com');
    cohost = await t.signIn('helper@gmail.com');
    stranger = await t.signIn('stranger@gmail.com');
    signInLater = () => t.signIn('later@gmail.com');
  });
  afterAll(() => app.close());

  it('lets the owner add a co-host by email, in any letter case, who then sees the event', async () => {
    const ev = await newEvent();
    expect((await as(cohost).get(`/events/${ev.id}`).expect(404)).status).toBe(404);

    const added = await as(owner).post(`/events/${ev.id}/cohosts`, { email: '  Helper@Gmail.com ' }).expect(201);
    expect(added.body).toMatchObject({
      owner: { email: 'owner@gmail.com' },
      me: 'owner@gmail.com',
      isOwner: true,
      cohosts: [{ email: 'helper@gmail.com', joined: true }],
      max: 1,
    });

    const seen = await as(cohost).get(`/events/${ev.id}`).expect(200);
    expect(seen.body.role).toBe('cohost');
    expect((await as(owner).get(`/events/${ev.id}`).expect(200)).body.role).toBe('owner');
    const mine = (await as(cohost).get('/events').expect(200)).body.events.find((e: { id: string }) => e.id === ev.id);
    expect(mine).toMatchObject({ role: 'cohost' });
    expect((await as(cohost).get(`/events/${ev.id}/cohosts`).expect(200)).body.isOwner).toBe(false);
  });

  it('lets a co-host work on everything but deleting the event and choosing co-hosts', async () => {
    const ev = await newEvent();
    await as(owner).post(`/events/${ev.id}/cohosts`, { email: 'helper@gmail.com' }).expect(201);

    await as(cohost).patch(`/events/${ev.id}`, { name1: 'Revanth', name2: 'Athira' }).expect(200);
    await as(cohost).patch(`/events/${ev.id}/functions/${ev.functions[0].id}`, { date: '2027-01-24' }).expect(200);
    const guest = (await as(cohost).post(`/events/${ev.id}/guests`, { name: 'Thomas family' }).expect(201)).body;
    await as(owner).patch(`/events/${ev.id}/guests/${guest.id}`, { people: 3 }).expect(200);
    await as(cohost).get(`/events/${ev.id}/replies`).expect(200);
    await as(cohost).post(`/events/${ev.id}/publish`).expect(200);
    expect((await as(owner).get(`/events/${ev.id}`).expect(200)).body).toMatchObject({ name1: 'Revanth', status: 'published' });

    // Owner only.
    await as(cohost).delete(`/events/${ev.id}`).expect(403);
    await as(cohost).post(`/events/${ev.id}/cohosts`, { email: 'someone@gmail.com' }).expect(403);
    await as(cohost).delete(`/events/${ev.id}/cohosts/${encodeURIComponent('owner@gmail.com')}`).expect(403);
    await as(owner).get(`/events/${ev.id}`).expect(200);
  });

  it('keeps the event from everyone else', async () => {
    const ev = await newEvent();
    await as(owner).post(`/events/${ev.id}/cohosts`, { email: 'helper@gmail.com' }).expect(201);
    await as(stranger).get(`/events/${ev.id}`).expect(404);
    await as(stranger).patch(`/events/${ev.id}`, { name1: 'X' }).expect(404);
    await as(stranger).get(`/events/${ev.id}/cohosts`).expect(404);
    await as(stranger).post(`/events/${ev.id}/cohosts`, { email: 'stranger@gmail.com' }).expect(404);
    await as(stranger).delete(`/events/${ev.id}/cohosts/helper%40gmail.com`).expect(404);
    await as(stranger).delete(`/events/${ev.id}`).expect(404);
    await http().get(`/api/events/${ev.id}/cohosts`).expect(401);
    expect((await as(stranger).get('/events').expect(200)).body.events.map((e: { id: string }) => e.id)).not.toContain(ev.id);
  });

  it('works for someone who has not signed in yet, once they do', async () => {
    const ev = await newEvent();
    const added = await as(owner).post(`/events/${ev.id}/cohosts`, { email: 'later@gmail.com' }).expect(201);
    expect(added.body.cohosts).toEqual([expect.objectContaining({ email: 'later@gmail.com', joined: false })]);

    // Once they sign in with that address, the event is theirs to open.
    const lateCookie = await signInLater();
    expect((await as(lateCookie).get(`/events/${ev.id}`).expect(200)).body.role).toBe('cohost');
    expect((await as(owner).get(`/events/${ev.id}/cohosts`).expect(200)).body.cohosts[0].joined).toBe(true);
  });

  it('checks the address and the list', async () => {
    const ev = await newEvent();
    const url = `/events/${ev.id}/cohosts`;
    await as(owner).post(url, { email: 'not-an-email' }).expect(400);
    await as(owner).post(url, { email: 'a@gmail.com', role: 'admin' }).expect(400);
    const self = await as(owner).post(url, { email: 'Owner@gmail.com' }).expect(400);
    expect(self.body.message[0]).toMatch(/your own address/);

    await as(owner).post(url, { email: 'a@gmail.com' }).expect(201);
    await as(owner).post(url, { email: 'A@gmail.com' }).expect(409);

    // Only one co-host: a second needs the first removed.
    const full = await as(owner).post(url, { email: 'second@gmail.com' }).expect(400);
    expect(full.body.message).toEqual(['email: An event can have only 1 co-host. Remove the current one first.']);
    await as(owner).delete(`${url}/a%40gmail.com`).expect(200);
    const swapped = await as(owner).post(url, { email: 'second@gmail.com' }).expect(201);
    expect(swapped.body).toMatchObject({ max: 1, cohosts: [{ email: 'second@gmail.com' }] });
  });

  it('lets the owner remove a co-host, and a co-host leave', async () => {
    const ev = await newEvent();
    const url = `/events/${ev.id}/cohosts`;
    await as(owner).post(url, { email: 'helper@gmail.com' }).expect(201);
    await as(cohost).get(`/events/${ev.id}`).expect(200);

    // The co-host leaves.
    expect((await as(cohost).delete(`${url}/helper%40gmail.com`).expect(200)).body).toEqual({ left: true });
    await as(cohost).get(`/events/${ev.id}`).expect(404);
    await as(owner).get(`/events/${ev.id}`).expect(200);

    // The owner removes.
    await as(owner).post(url, { email: 'helper@gmail.com' }).expect(201);
    const after = await as(owner).delete(`${url}/helper%40gmail.com`).expect(200);
    expect(after.body.cohosts).toEqual([]);
    await as(cohost).get(`/events/${ev.id}`).expect(404);
    await as(owner).delete(`${url}/helper%40gmail.com`).expect(404);
  });
});
