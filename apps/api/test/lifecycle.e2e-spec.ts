import type { INestApplication } from '@nestjs/common';
import { getDrizzleToken } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { Database } from '../src/db/database.js';
import { events } from '../src/db/schema.js';
import { addDays } from '../src/events/lifecycle.js';
import { PhotoRetentionService } from '../src/events/photos/photo-retention.service.js';
import { todayInIndia } from '../src/partners/engagement.service.js';
import { createTestApp } from './support.js';

describe('After the celebration: the page closes, the photos go, the host keeps the rest', () => {
  let app: INestApplication<App>;
  let host: string;
  const http = () => request(app.getHttpServer());
  const as = (cookie: string) => ({
    get: (url: string) => http().get(`/api${url}`).set('Cookie', cookie),
    patch: (url: string, body: object) => http().patch(`/api${url}`).set('Cookie', cookie).send(body),
    post: (url: string, body: object = {}) => http().post(`/api${url}`).set('Cookie', cookie).send(body),
    put: (url: string, body: object) => http().put(`/api${url}`).set('Cookie', cookie).send(body),
  });
  const today = todayInIndia();

  /** A published wedding whose only function is on `date`. */
  const wedding = async (date: string) => {
    const ev = (await as(host).post('/events', { type: 'wedding' }).expect(201)).body;
    await as(host).patch(`/events/${ev.id}`, { name1: 'Revanth', name2: 'Athira' }).expect(200);
    await as(host).patch(`/events/${ev.id}/functions/${ev.functions[0].id}`, { date }).expect(200);
    const slug = (await as(host).get(`/events/${ev.id}/link`).expect(200)).body.path.slice(1) as string;
    await app.get<Database>(getDrizzleToken()).update(events).set({ status: 'published' }).where(eq(events.id, ev.id));
    return { id: ev.id as string, fn: ev.functions[0].id as string, slug };
  };
  let photo: Buffer;
  const upload = (id: string) => {
    return http().post(`/api/events/${id}/photos`).set('Cookie', host).field('kind', 'hero').attach('file', photo, 'a.jpg');
  };

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    host = await t.signIn('lifecycle-host@example.com');
    photo = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#88aa66' } }).jpeg().toBuffer();
  });
  afterAll(() => app.close());

  it('stays open for guests until 30 days after the last function', async () => {
    const { slug } = await wedding(addDays(today, -30));
    await http().get(`/api/invites/${slug}`).expect(200);
  });

  it('then tells guests the celebration has ended, with enough for a thank-you page, and takes no more replies or wishes', async () => {
    const { id, slug } = await wedding(addDays(today, -31));
    const res = await http().get(`/api/invites/${slug}`).expect(410);
    expect(res.body.message).toMatch(/ended/);
    expect(res.body.ended).toMatchObject({ title: 'Revanth weds Athira', name1: 'Revanth', name2: 'Athira', lastDate: addDays(today, -31) });
    expect(res.body.ended.theme).toEqual(expect.any(String));
    expect(res.body.ended.albumUrl).toBeNull(); // no album shared
    // The host shares the Google Drive album: the closed page still links to it.
    const album = 'https://drive.google.com/drive/folders/abc123';
    await as(host).put(`/events/${id}/media`, { albumUrl: album }).expect(200);
    expect((await http().get(`/api/invites/${slug}`).expect(410)).body.ended.albumUrl).toBe(album);
    // Unless they hid it.
    await as(host).put(`/events/${id}/media`, { showAlbum: false }).expect(200);
    expect((await http().get(`/api/invites/${slug}`).expect(410)).body.ended.albumUrl).toBeNull();
    await http().post(`/api/invites/${slug}/replies`).send({ name: 'Late', attending: false }).expect(410);
    await http().post(`/api/invites/${slug}/wishes`).send({ name: 'Late', message: 'Congratulations' }).expect(410);
    await http().get(`/api/invites/${slug}/share`).expect(410);

    // The host still has everything.
    const detail = (await as(host).get(`/events/${id}`).expect(200)).body;
    expect(detail.lifecycle).toMatchObject({ closed: true, closesOn: addDays(today, -1), photosDue: false });
    await as(host).get(`/events/${id}/replies`).expect(200);
    await as(host).get(`/events/${id}/guests`).expect(200);
  });

  it('deletes the photos 30 days after the page closes, keeps the event, and takes no new ones', async () => {
    const { id, fn } = await wedding(addDays(today, 10));
    const photo = (await upload(id).expect(201)).body;
    const retention = app.get(PhotoRetentionService);
    expect(await retention.run()).toBe(0); // not yet

    // The celebration was 60 days ago.
    await as(host).patch(`/events/${id}/functions/${fn}`, { date: addDays(today, -60) }).expect(200);
    expect(await retention.run()).toBeGreaterThanOrEqual(1);

    await http().get(photo.urls.md).expect(404); // the files are gone
    const detail = (await as(host).get(`/events/${id}`).expect(200)).body;
    expect(detail.photos.hero).toBeNull();
    expect(detail.lifecycle).toMatchObject({ closed: true, photosDue: true, photosDeletedAt: expect.any(String) });
    expect(detail.name1).toBe('Revanth'); // the event itself stays
    expect((await upload(id).expect(409)).body.message).toMatch(/no longer kept/);
    expect(await retention.run()).toBe(0); // nothing left to do
  });

  it('never closes an event without a date', async () => {
    const ev = (await as(host).post('/events', { type: 'wedding' }).expect(201)).body;
    expect((await as(host).get(`/events/${ev.id}`).expect(200)).body.lifecycle).toMatchObject({ closed: false, closesOn: null });
  });
});
