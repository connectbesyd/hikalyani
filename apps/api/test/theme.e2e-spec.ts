import type { INestApplication } from '@nestjs/common';
import { getDrizzleToken } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { Database } from '../src/db/database.js';
import { events } from '../src/db/schema.js';
import { createTestApp } from './support.js';

describe('C9/C10: theme and design options', () => {
  let app: INestApplication<App>;
  let host: string;
  const http = () => request(app.getHttpServer());
  const patch = (id: string, body: object) => http().patch(`/api/events/${id}`).set('Cookie', host).send(body);
  const newEvent = async () => (await http().post('/api/events').set('Cookie', host).send({ type: 'wedding' }).expect(201)).body;

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    host = await t.signIn('designer@example.com');
  });
  afterAll(() => app.close());

  it('starts with the Kasavu theme, with every section shown', async () => {
    const event = await newEvent();
    expect(event).toMatchObject({
      template: 'editorial',
      theme: 'kasavu',
      accentColor: null,
      showCountdown: true,
      showGallery: true,
      showWishes: true,
      showStream: true,
    });
  });

  it('saves the theme and its options', async () => {
    const { id } = await newEvent();
    await patch(id, { theme: 'night' }).expect(200);
    const res = await patch(id, { accentColor: '#C9A86A', showCountdown: false, showStream: false }).expect(200);
    expect(res.body).toMatchObject({
      theme: 'night',
      accentColor: '#c9a86a',
      showCountdown: false,
      showGallery: true,
      showStream: false,
    });
  });

  it("a new theme starts from its own accent, unless one is sent with it", async () => {
    const { id } = await newEvent();
    await patch(id, { accentColor: '#7a1f2b' }).expect(200);
    expect((await patch(id, { theme: 'temple' }).expect(200)).body.accentColor).toBeNull();
    expect((await patch(id, { theme: 'emerald', accentColor: '#2f6b4f' }).expect(200)).body.accentColor).toBe('#2f6b4f');
  });

  it('offers six colours on every template, and keeps the chosen one when the template changes', async () => {
    const { id } = await newEvent();
    await patch(id, { accentColor: '#7a1f2b' }).expect(200);
    // A new template keeps the colour, and forgets the old accent.
    const arch = (await patch(id, { template: 'arch' }).expect(200)).body;
    expect(arch).toMatchObject({ template: 'arch', theme: 'kasavu', accentColor: null });
    expect((await patch(id, { theme: 'blush' }).expect(200)).body).toMatchObject({ template: 'arch', theme: 'blush' });
    // Both together.
    expect((await patch(id, { template: 'monogram', theme: 'classic' }).expect(200)).body).toMatchObject({ template: 'monogram', theme: 'classic' });
    expect((await patch(id, { template: 'editorial' }).expect(200)).body).toMatchObject({ template: 'editorial', theme: 'classic' });
    await patch(id, { template: 'bogus' }).expect(400);
  });

  it('refuses colours that were retired', async () => {
    const { id } = await newEvent();
    for (const theme of ['olive', 'monsoon', 'ivory', 'mono', 'sage', 'ink', 'wine', 'cream', 'midnight', 'umber']) {
      await patch(id, { theme }).expect(400);
    }
  });

  it('shows an event saved with a retired colour in the template\'s own colour', async () => {
    const { id } = await newEvent();
    await patch(id, { template: 'arch' }).expect(200);
    await app.get<Database>(getDrizzleToken()).update(events).set({ theme: 'ivory' }).where(eq(events.id, id));
    expect((await http().get(`/api/events/${id}`).set('Cookie', host).expect(200)).body).toMatchObject({ template: 'arch', theme: 'blush' });
  });

  it('gives the guest page the template', async () => {
    const { id } = await newEvent();
    const detail = (await http().get(`/api/events/${id}`).set('Cookie', host).expect(200)).body;
    await patch(id, { template: 'monogram' }).expect(200);
    await http().patch(`/api/events/${id}/functions/${detail.functions[0].id}`).set('Cookie', host).send({ date: '2027-01-24' }).expect(200);
    const slug = (await http().get(`/api/events/${id}/link`).set('Cookie', host).expect(200)).body.path.slice(1);
    await app.get<Database>(getDrizzleToken()).update(events).set({ status: 'published' }).where(eq(events.id, id));
    const page = (await http().get(`/api/invites/${slug}`).expect(200)).body;
    expect(page.event).toMatchObject({ template: 'monogram', theme: 'kasavu' });
  });

  it('refuses unknown themes and colours', async () => {
    const { id } = await newEvent();
    await patch(id, { theme: 'neon' }).expect(400);
    for (const accentColor of ['red', '#fff', 'url(javascript:x)', '#12345g']) {
      await patch(id, { accentColor }).expect(400);
    }
    await patch(id, { showGallery: 'no' }).expect(400);
  });

  it('gives the guest page the design, and hides the gallery when asked', async () => {
    const { id } = await newEvent();
    const photo = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#88aa66' } }).jpeg().toBuffer();
    await http().post(`/api/events/${id}/photos`).set('Cookie', host).field('kind', 'gallery').attach('file', photo, 'a.jpg').expect(201);
    const detail = (await http().get(`/api/events/${id}`).set('Cookie', host).expect(200)).body;
    await http().patch(`/api/events/${id}/functions/${detail.functions[0].id}`).set('Cookie', host).send({ date: '2027-01-24' }).expect(200);
    const link = (await http().get(`/api/events/${id}/link`).set('Cookie', host).expect(200)).body;
    await app.get<Database>(getDrizzleToken()).update(events).set({ status: 'published' }).where(eq(events.id, id));
    const open = () => http().get(`/api${`/invites/${link.path.slice(1)}`}`).expect(200);

    await patch(id, { theme: 'emerald' }).expect(200);
    const shown = (await open()).body.event;
    expect(shown).toMatchObject({ theme: 'emerald', showGallery: true });
    expect(shown.gallery).toHaveLength(1);

    await patch(id, { showGallery: false }).expect(200);
    expect((await open()).body.event.gallery).toEqual([]);
  });
});
