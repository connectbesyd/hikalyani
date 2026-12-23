import type { INestApplication } from '@nestjs/common';
import { getDrizzleToken } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { Database } from '../src/db/database.js';
import { events } from '../src/db/schema.js';
import { todayInIndia } from '../src/common/today.js';
import { addDays } from '../src/events/lifecycle.js';
import { createTestApp } from './support.js';

/** A celebration a few days ago: over, but its invitation still open (it closes 30 days after). */
const RECENT = addDays(todayInIndia(), -5);

describe('D9: the album and the live stream', () => {
  let app: INestApplication<App>;
  let admin: string;
  let photographer: string;
  let host: string;
  let stranger: string;
  const http = () => request(app.getHttpServer());
  const as = (cookie: string) => ({
    get: (url: string) => http().get(`/api${url}`).set('Cookie', cookie),
    put: (url: string, body: object = {}) => http().put(`/api${url}`).set('Cookie', cookie).send(body),
    post: (url: string, body: object = {}) => http().post(`/api${url}`).set('Cookie', cookie).send(body),
    patch: (url: string, body: object) => http().patch(`/api${url}`).set('Cookie', cookie).send(body),
  });
  const ALBUM = 'https://drive.google.com/drive/folders/1AbCdEf';
  const STREAM = 'https://www.youtube.com/watch?v=abc123xyz';

  /** A published wedding, dated as asked, with its address. */
  const newEvent = async (date: string) => {
    const ev = (await as(host).post('/events', { type: 'wedding' }).expect(201)).body;
    await as(host).patch(`/events/${ev.id}`, { name1: 'Revanth', name2: 'Athira' }).expect(200);
    await as(host).patch(`/events/${ev.id}/functions/${ev.functions[0].id}`, { date }).expect(200);
    const slug = (await as(host).get(`/events/${ev.id}/link`).expect(200)).body.path.slice(1);
    await app.get<Database>(getDrizzleToken()).update(events).set({ status: 'published' }).where(eq(events.id, ev.id));
    return { id: ev.id as string, slug };
  };
  const media = async (slug: string) => (await http().get(`/api/invites/${slug}`).expect(200)).body.media;

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    admin = await t.signIn('admin@example.com');
    photographer = await t.signIn('media.photos@gmail.com');
    host = await t.signIn('media-host@gmail.com');
    stranger = await t.signIn('media-stranger@gmail.com');
    const id = (await as(photographer).put('/partners/me', { studioName: 'Moments Studio' }).expect(200)).body.id;
    await as(admin).post(`/admin/photographers/${id}/approve`).expect(200);
  });
  afterAll(() => app.close());

  it('lets the host set and clear the links, and choose what guests see', async () => {
    const { id } = await newEvent('2020-01-01');
    expect((await as(host).get(`/events/${id}/media`).expect(200)).body).toEqual({
      albumUrl: null,
      streamUrl: null,
      streamStartsAt: null,
      showAlbum: true,
      showStream: true,
    });

    const set = (await as(host).put(`/events/${id}/media`, { albumUrl: ALBUM, streamUrl: STREAM, streamStartsAt: '2027-01-24T10:00:00+05:30' }).expect(200)).body;
    expect(set).toMatchObject({ albumUrl: ALBUM, streamUrl: STREAM, streamStartsAt: '2027-01-24T04:30:00.000Z' });

    // What is not sent stays; empty or null clears.
    expect((await as(host).put(`/events/${id}/media`, { showAlbum: false }).expect(200)).body).toMatchObject({ albumUrl: ALBUM, showAlbum: false });
    expect((await as(host).put(`/events/${id}/media`, { albumUrl: '' }).expect(200)).body.albumUrl).toBeNull();
    expect((await as(host).put(`/events/${id}/media`, { streamStartsAt: null }).expect(200)).body.streamStartsAt).toBeNull();

    await as(stranger).get(`/events/${id}/media`).expect(404);
    await as(stranger).put(`/events/${id}/media`, { albumUrl: ALBUM }).expect(404);
    await http().get(`/api/events/${id}/media`).expect(401);
  });

  it('only takes safe links', async () => {
    const { id } = await newEvent('2020-01-02');
    const bad = async (body: object) => (await as(host).put(`/events/${id}/media`, body).expect(400)).body.message as string[];
    expect(await bad({ albumUrl: 'http://drive.google.com/x' })).toHaveLength(1);
    expect(await bad({ albumUrl: 'https://evil.example/drive.google.com' })).toHaveLength(1);
    expect(await bad({ albumUrl: 'https://drive.google.com.evil.example/x' })).toHaveLength(1);
    expect(await bad({ albumUrl: 'javascript:alert(1)' })).toHaveLength(1);
    expect(await bad({ albumUrl: 'https://dropbox.com/x' })).toHaveLength(1);
    expect(await bad({ streamUrl: 'https://vimeo.com/1' })).toHaveLength(1);
    expect(await bad({ streamUrl: `https://youtube.com/${'a'.repeat(300)}` })).toHaveLength(1);
    expect(await bad({ streamStartsAt: 'tomorrow' })).toHaveLength(1);
    expect(await bad({ showAlbum: 'yes' })).toHaveLength(1);
    expect(await bad({ slug: 'x' })).toHaveLength(1);
    for (const ok of ['https://photos.app.goo.gl/abc', 'https://photos.google.com/share/abc', 'https://www.drive.google.com/x']) {
      await as(host).put(`/events/${id}/media`, { albumUrl: ok }).expect(200);
    }
    for (const ok of ['https://youtu.be/abc123xyz', 'https://m.youtube.com/watch?v=1', 'https://fb.watch/abc', 'https://www.facebook.com/x/videos/1']) {
      await as(host).put(`/events/${id}/media`, { streamUrl: ok }).expect(200);
    }
  });

  it('shows guests the stream, and the album once the event has begun', async () => {
    const past = await newEvent(RECENT);
    const future = await newEvent('2099-02-01');
    for (const ev of [past, future]) {
      await as(host).put(`/events/${ev.id}/media`, { albumUrl: ALBUM, streamUrl: STREAM, streamStartsAt: '2099-02-01T10:00:00+05:30' }).expect(200);
    }

    expect(await media(past.slug)).toEqual({ stream: { url: STREAM, startsAt: '2099-02-01T04:30:00.000Z' }, albumUrl: ALBUM });
    // An upcoming event: the stream is announced, the album is not out yet.
    expect(await media(future.slug)).toEqual({ stream: { url: STREAM, startsAt: '2099-02-01T04:30:00.000Z' }, albumUrl: null });

    // The host hides each.
    await as(host).put(`/events/${past.id}/media`, { showAlbum: false }).expect(200);
    expect((await media(past.slug)).albumUrl).toBeNull();
    await as(host).put(`/events/${past.id}/media`, { showStream: false }).expect(200);
    expect((await media(past.slug)).stream).toBeNull();
    // The Theme step's "stream" switch is the same switch.
    await as(host).patch(`/events/${past.id}`, { showStream: true }).expect(200);
    expect((await media(past.slug)).stream).not.toBeNull();
    await as(host).put(`/events/${past.id}/media`, { showAlbum: true, albumUrl: null, streamUrl: null }).expect(200);
    expect(await media(past.slug)).toEqual({ stream: null, albumUrl: null });
  });

  it('lets an accepted photographer share the links, and nothing else', async () => {
    const { id, slug } = await newEvent(RECENT);
    const url = `/partners/me/requests/${id}/links`;
    const links = { albumUrl: ALBUM, streamUrl: STREAM, streamStartsAt: `${RECENT}T10:00:00+05:30` };

    // Not credited, then credited but not accepted: no.
    await as(photographer).put(url, links).expect(404);
    await as(host).put(`/events/${id}/photographer`, { slug: 'moments-studio' }).expect(200);
    await as(photographer).put(url, links).expect(404);
    expect((await media(slug)).albumUrl).toBeNull();

    await as(photographer).post(`/partners/me/requests/${id}/accept`).expect(204);
    const set = (await as(photographer).put(url, links).expect(200)).body;
    expect(set).toMatchObject({ albumUrl: ALBUM, streamUrl: STREAM, streamStartsAt: `${RECENT}T04:30:00.000Z` });

    // Guests see it; the host sees it; the photographer sees it in their requests.
    expect(await media(slug)).toEqual({ stream: { url: STREAM, startsAt: `${RECENT}T04:30:00.000Z` }, albumUrl: ALBUM });
    expect((await as(host).get(`/events/${id}/media`).expect(200)).body).toMatchObject({ albumUrl: ALBUM, streamUrl: STREAM });
    expect((await as(photographer).get('/partners/me/requests').expect(200)).body.requests.find((r: { eventId: string }) => r.eventId === id)).toMatchObject({
      albumUrl: ALBUM,
      streamUrl: STREAM,
    });

    // Only the two links: the host's choices and the rest of the event are not theirs.
    await as(photographer).put(url, { showAlbum: false }).expect(400);
    await as(photographer).put(url, { albumUrl: 'https://evil.example/x' }).expect(400);
    expect((await as(photographer).put(url, { albumUrl: null }).expect(200)).body).toMatchObject({ albumUrl: null, streamUrl: STREAM });
    // The host can hide what the photographer shared.
    await as(host).put(`/events/${id}/media`, { showStream: false }).expect(200);
    expect((await media(slug)).stream).toBeNull();

    // Another photographer, or a declined credit, cannot touch it.
    await as(stranger).put(url, links).expect(404);
    await as(photographer).post(`/partners/me/requests/${id}/decline`).expect(204);
    await as(photographer).put(url, links).expect(404);
    await http().put(`/api${url}`).send(links).expect(401);
  });

  it('does not show an unpublished event', async () => {
    const ev = (await as(host).post('/events', { type: 'wedding' }).expect(201)).body;
    await as(host).patch(`/events/${ev.id}/functions/${ev.functions[0].id}`, { date: '2020-01-01' }).expect(200);
    const slug = (await as(host).get(`/events/${ev.id}/link`).expect(200)).body.path.slice(1);
    await as(host).put(`/events/${ev.id}/media`, { albumUrl: ALBUM, streamUrl: STREAM }).expect(200);
    await http().get(`/api/invites/${slug}`).expect(404);
    expect((await as(host).get(`/invites/${slug}/preview`).expect(200)).body.media).toEqual({ stream: { url: STREAM, startsAt: null }, albumUrl: ALBUM });
  });
});
