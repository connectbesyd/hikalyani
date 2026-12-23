import type { INestApplication } from '@nestjs/common';
import { getDrizzleToken } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import sharp from 'sharp';
import type { App } from 'supertest/types.js';
import type { Database } from '../src/db/database.js';
import { events } from '../src/db/schema.js';
import { createTestApp } from './support.js';

describe('D11: the preview when an invitation link is shared', () => {
  let app: INestApplication<App>;
  let host: string;
  const http = () => request(app.getHttpServer());
  const as = (cookie: string) => ({
    get: (url: string) => http().get(`/api${url}`).set('Cookie', cookie),
    post: (url: string, body: object = {}) => http().post(`/api${url}`).set('Cookie', cookie).send(body),
    patch: (url: string, body: object) => http().patch(`/api${url}`).set('Cookie', cookie).send(body),
  });

  /** A wedding with a date, its address, published unless told otherwise. */
  const newEvent = async (names: [string, string], publish = true, fn: object = { date: '2027-01-24', venueName: 'Lulu Convention Centre' }) => {
    const ev = (await as(host).post('/events', { type: 'wedding' }).expect(201)).body;
    await as(host).patch(`/events/${ev.id}`, { name1: names[0], name2: names[1], message: 'Please join us for the celebration.' }).expect(200);
    await as(host).patch(`/events/${ev.id}/functions/${ev.functions[0].id}`, fn).expect(200);
    const slug = (await as(host).get(`/events/${ev.id}/link`).expect(200)).body.path.slice(1);
    if (publish) await app.get<Database>(getDrizzleToken()).update(events).set({ status: 'published' }).where(eq(events.id, ev.id));
    return { id: ev.id as string, slug };
  };
  const hero = async (id: string, width: number, height: number) => {
    const photo = await sharp({ create: { width, height, channels: 3, background: '#88aa66' } }).jpeg().toBuffer();
    await http().post(`/api/events/${id}/photos`).set('Cookie', host).field('kind', 'hero').attach('file', photo, 'a.jpg').expect(201);
  };

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    host = await t.signIn('share-host@gmail.com');
  });
  afterAll(() => app.close());

  it('gives the title, a description with the date and venue, and the page and picture addresses', async () => {
    const { slug } = await newEvent(['Revanth', 'Athira']);
    const meta = (await http().get(`/api/invites/${slug}/share`).expect(200)).body;
    expect(meta).toEqual({
      title: 'Revanth weds Athira · You are invited',
      description: 'Sunday, 24 January 2027 · Lulu Convention Centre. Please join us for the celebration.',
      url: `http://localhost:5173/${slug}`,
      image: `http://localhost:5173/api/invites/${slug}/share-image.jpg`,
    });
  });

  it('uses the first function when there are several, and a kind default when the host wrote no message', async () => {
    const ev = (await as(host).post('/events', { type: 'wedding', functions: ['haldi', 'wedding', 'reception'] }).expect(201)).body;
    await as(host).patch(`/events/${ev.id}`, { name1: 'A', name2: 'B' }).expect(200);
    await as(host).patch(`/events/${ev.id}/functions/${ev.functions[2].id}`, { date: '2027-03-05' }).expect(200);
    await as(host).patch(`/events/${ev.id}/functions/${ev.functions[0].id}`, { date: '2027-03-01', venueAddress: 'Kochi' }).expect(200);
    const slug = (await as(host).get(`/events/${ev.id}/link`).expect(200)).body.path.slice(1);
    await app.get<Database>(getDrizzleToken()).update(events).set({ status: 'published' }).where(eq(events.id, ev.id));
    const meta = (await http().get(`/api/invites/${slug}/share`).expect(200)).body;
    expect(meta.description).toBe('Monday, 1 March 2027 · Kochi. You are warmly invited. Please open the invitation and let us know if you can come.');
  });

  it('shortens a long message, on one line', async () => {
    const { id, slug } = await newEvent(['Long', 'Message']);
    await as(host).patch(`/events/${id}`, { message: `Dear family,\n\n${'We would love to see you. '.repeat(30)}` }).expect(200);
    const { description } = (await http().get(`/api/invites/${slug}/share`).expect(200)).body;
    expect(description.length).toBeLessThanOrEqual(200);
    expect(description.endsWith('…')).toBe(true);
    expect(description).not.toContain('\n');
  });

  it('shows nothing about a draft or an address that does not exist', async () => {
    const { slug } = await newEvent(['Secret', 'Plans'], false);
    for (const path of [`${slug}/share`, `${slug}/share-image.jpg`, 'nothing-here-01-01-27/share', 'nothing-here-01-01-27/share-image.jpg']) {
      await http().get(`/api/invites/${path}`).expect(404);
    }
    await http().get('/api/invites/Not_A_Slug/share').expect(400);
  });

  it('makes a 1200x630 picture from the main photo, cropped around its focus point', async () => {
    const { id, slug } = await newEvent(['Photo', 'Couple']);
    await hero(id, 1600, 2400);
    await as(host).get(`/events/${id}`).expect(200);
    const res = await http().get(`/api/invites/${slug}/share-image.jpg`).buffer(true).parse((r, cb) => {
      const chunks: Buffer[] = [];
      r.on('data', (c: Buffer) => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    }).expect(200);
    expect(res.headers['content-type']).toBe('image/jpeg');
    expect(res.headers['cache-control']).toMatch(/max-age/);
    const info = await sharp(res.body as Buffer).metadata();
    expect(info).toMatchObject({ format: 'jpeg', width: 1200, height: 630 });
  });

  it('makes a names card when there is no photo yet, whatever characters the names have', async () => {
    const { slug } = await newEvent(['<b>Anu</b> & "Joe"', "O'Neil"]);
    const res = await http().get(`/api/invites/${slug}/share-image.jpg`).buffer(true).parse((r, cb) => {
      const chunks: Buffer[] = [];
      r.on('data', (c: Buffer) => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    }).expect(200);
    expect(await sharp(res.body as Buffer).metadata()).toMatchObject({ format: 'jpeg', width: 1200, height: 630 });
  });
});
