import type { INestApplication } from '@nestjs/common';
import sharp from 'sharp';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { MAX_GALLERY_PHOTOS } from '../src/events/photos/photos.service.js';
import { createTestApp } from './support.js';

const jpeg = (width = 1600, height = 1200) =>
  sharp({ create: { width, height, channels: 3, background: { r: 180, g: 90, b: 60 } } })
    .jpeg()
    .toBuffer();

describe('C7/C8: event photos', () => {
  let app: INestApplication<App>;
  let host: string;
  let other: string;
  let photo: Buffer;

  const http = () => request(app.getHttpServer());
  const newEvent = async () =>
    (await http().post('/api/events').set('Cookie', host).send({ type: 'wedding' }).expect(201)).body as {
      id: string;
    };
  const upload = (cookie: string, eventId: string, kind: string, file: Buffer = photo, name = 'photo.jpg') =>
    http().post(`/api/events/${eventId}/photos`).set('Cookie', cookie).field('kind', kind).attach('file', file, name);

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    host = await t.signIn('photos-host@example.com');
    other = await t.signIn('photos-other@example.com');
    photo = await jpeg();
  });

  afterAll(() => app.close());

  it('uploads a main photo and serves it in three sizes, publicly and cacheably', async () => {
    const { id } = await newEvent();
    const res = await upload(host, id, 'hero').expect(201);
    expect(res.body).toMatchObject({ kind: 'hero', width: 1600, height: 1200, focalX: 0.5, focalY: 0.5 });
    expect(res.body.urls.md).toBe(`/api/photos/${res.body.id}/md.webp`);

    // No session needed: guests will load these on the event page.
    const file = await http().get(res.body.urls.md).buffer(true).expect(200);
    expect(file.headers['content-type']).toBe('image/webp');
    expect(file.headers['cache-control']).toContain('immutable');
    expect((await sharp(file.body).metadata()).width).toBe(1200);

    const event = await http().get(`/api/events/${id}`).set('Cookie', host).expect(200);
    expect(event.body.photos.hero.id).toBe(res.body.id);
    expect(event.body.photos.gallery).toEqual([]);

    const list = await http().get('/api/events').set('Cookie', host).expect(200);
    expect(list.body.events.find((e: { id: string }) => e.id === id).heroUrl).toBe(res.body.urls.sm);
  });

  it('a new main photo replaces the old one, and its files are removed', async () => {
    const { id } = await newEvent();
    const first = (await upload(host, id, 'hero').expect(201)).body;
    const second = (await upload(host, id, 'hero').expect(201)).body;
    const event = await http().get(`/api/events/${id}`).set('Cookie', host).expect(200);
    expect(event.body.photos.hero.id).toBe(second.id);
    await http().get(first.urls.sm).expect(404);
  });

  it('C8: saves the focus point that keeps faces in view', async () => {
    const { id } = await newEvent();
    const hero = (await upload(host, id, 'hero').expect(201)).body;
    const res = await http()
      .patch(`/api/events/${id}/photos/${hero.id}`)
      .set('Cookie', host)
      .send({ focalX: 0.3, focalY: 0.25 })
      .expect(200);
    expect(res.body).toMatchObject({ focalX: 0.3, focalY: 0.25 });
    await http()
      .patch(`/api/events/${id}/photos/${hero.id}`)
      .set('Cookie', host)
      .send({ focalX: 1.5, focalY: 0 })
      .expect(400);
  });

  it('builds a gallery, reorders it and removes photos', async () => {
    const { id } = await newEvent();
    const a = (await upload(host, id, 'gallery').expect(201)).body;
    const b = (await upload(host, id, 'gallery').expect(201)).body;
    const c = (await upload(host, id, 'gallery').expect(201)).body;

    const reordered = await http()
      .put(`/api/events/${id}/photos/order`)
      .set('Cookie', host)
      .send({ ids: [c.id, a.id, b.id] })
      .expect(200);
    expect(reordered.body.gallery.map((p: { id: string }) => p.id)).toEqual([c.id, a.id, b.id]);

    // The order must name every gallery photo exactly once.
    await http().put(`/api/events/${id}/photos/order`).set('Cookie', host).send({ ids: [c.id, a.id] }).expect(400);
    await http()
      .put(`/api/events/${id}/photos/order`)
      .set('Cookie', host)
      .send({ ids: [c.id, a.id, a.id] })
      .expect(400);

    await http().delete(`/api/events/${id}/photos/${a.id}`).set('Cookie', host).expect(204);
    await http().get(a.urls.sm).expect(404);
    const event = await http().get(`/api/events/${id}`).set('Cookie', host).expect(200);
    expect(event.body.photos.gallery.map((p: { id: string }) => p.id)).toEqual([c.id, b.id]);
  });

  it(`stops the gallery at ${MAX_GALLERY_PHOTOS} photos`, async () => {
    const { id } = await newEvent();
    const tiny = await jpeg(64, 48);
    for (let i = 0; i < MAX_GALLERY_PHOTOS; i++) await upload(host, id, 'gallery', tiny).expect(201);
    const full = await upload(host, id, 'gallery', tiny).expect(409);
    expect(full.body.message).toContain(`${MAX_GALLERY_PHOTOS}`);
    await upload(host, id, 'hero', tiny).expect(201); // the main photo doesn't count
  }, 60_000);

  it('refuses files that are not photos, whatever their name says', async () => {
    const { id } = await newEvent();
    await upload(host, id, 'hero', Buffer.from('%PDF-1.7 not a photo'), 'photo.jpg').expect(415);
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    await upload(host, id, 'hero', svg, 'photo.svg').expect(415);
    await http().post(`/api/events/${id}/photos`).set('Cookie', host).field('kind', 'hero').expect(400); // no file
    await upload(host, id, 'cover').expect(400); // unknown kind
  });

  it('refuses uploads over 15 MB', async () => {
    const { id } = await newEvent();
    await upload(host, id, 'hero', Buffer.alloc(16 * 1024 * 1024, 1)).expect(413);
  });

  it("another user can't add, change or remove photos of the event", async () => {
    const { id } = await newEvent();
    const hero = (await upload(host, id, 'hero').expect(201)).body;
    await upload(other, id, 'gallery').expect(404);
    await http().patch(`/api/events/${id}/photos/${hero.id}`).set('Cookie', other).send({ focalX: 0, focalY: 0 }).expect(404);
    await http().delete(`/api/events/${id}/photos/${hero.id}`).set('Cookie', other).expect(404);
    await http().put(`/api/events/${id}/photos/order`).set('Cookie', other).send({ ids: [] }).expect(404);
    await http().get(hero.urls.sm).expect(200); // still there
    await http().post(`/api/events/${id}/photos`).field('kind', 'hero').attach('file', photo, 'a.jpg').expect(401);
  });

  it('deleting the event deletes its photo files', async () => {
    const { id } = await newEvent();
    const hero = (await upload(host, id, 'hero').expect(201)).body;
    const pic = (await upload(host, id, 'gallery').expect(201)).body;
    await http().delete(`/api/events/${id}`).set('Cookie', host).expect(204);
    await http().get(hero.urls.lg).expect(404);
    await http().get(pic.urls.sm).expect(404);
  });

  it('serves only known sizes of valid photo ids', async () => {
    await http().get('/api/photos/not-a-uuid/sm.webp').expect(400);
    await http().get('/api/photos/7b0c6f0e-6c3a-4c55-9a43-5d3c1f0b7a11/original.jpg').expect(400);
    await http().get('/api/photos/7b0c6f0e-6c3a-4c55-9a43-5d3c1f0b7a11/sm.webp').expect(404);
  });
});
