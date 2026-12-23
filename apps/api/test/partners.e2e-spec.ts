import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import sharp from 'sharp';
import type { App } from 'supertest/types.js';
import { createTestApp } from './support.js';

describe('Photographer profiles, the directory and the admin area', () => {
  let app: INestApplication<App>;
  let admin: string;
  let anu: string;
  let biju: string;
  let nobody: string;
  let signIn: (email: string) => Promise<string>;
  const http = () => request(app.getHttpServer());
  const as = (cookie: string) => ({
    get: (url: string) => http().get(`/api${url}`).set('Cookie', cookie),
    put: (url: string, body: object) => http().put(`/api${url}`).set('Cookie', cookie).send(body),
    post: (url: string, body: object = {}) => http().post(`/api${url}`).set('Cookie', cookie).send(body),
    delete: (url: string) => http().delete(`/api${url}`).set('Cookie', cookie),
  });
  const jpeg = () => sharp({ create: { width: 800, height: 600, channels: 3, background: '#88aa66' } }).jpeg().toBuffer();
  /** Uploads a photo and checks the status (default 201). */
  const upload = async (cookie: string, kind: 'cover' | 'gallery', status = 201, extra: Record<string, string> = {}) => {
    let req = http().post('/api/partners/me/photos').set('Cookie', cookie).field('kind', kind);
    for (const [k, v] of Object.entries(extra)) req = req.field(k, v);
    const res = await req.attach('file', await jpeg(), 'a.jpg');
    expect(res.status).toBe(status);
    return res;
  };

  const studio = (over: object = {}) => ({
    studioName: 'Lens & Light Studio',
    ownerName: 'Anu Joseph',
    phone: '+91 98470 12345',
    district: 'Ernakulam',
    areas: 'Kochi, Aluva, Kakkanad',
    services: ['wedding_photography', 'drone'],
    about: 'Candid wedding stories from Kochi.',
    packages: [{ name: 'Wedding day', price: '₹45,000', details: 'Two photographers, 400 edited photos' }],
    videos: ['https://www.youtube.com/watch?v=abc123'],
    instagram: 'https://instagram.com/lensandlight',
    website: 'https://lensandlight.example',
    ...over,
  });

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    signIn = t.signIn;
    admin = await t.signIn('admin@example.com');
    anu = await t.signIn('anu.photos@gmail.com');
    biju = await t.signIn('biju.photos@gmail.com');
    nobody = await t.signIn('nobody@gmail.com');
  });
  afterAll(() => app.close());

  it('creates a hidden profile on the first save, with an address made from the studio name', async () => {
    expect((await as(anu).get('/partners/me').expect(200)).body).toEqual({ profile: null });
    const saved = (await as(anu).put('/partners/me', studio()).expect(200)).body;
    expect(saved).toMatchObject({
      slug: 'lens-and-light-studio',
      status: 'draft',
      studioName: 'Lens & Light Studio',
      district: 'Ernakulam',
      services: ['wedding_photography', 'drone'],
      cover: null,
      gallery: [],
    });
    expect((await as(anu).get('/partners/me').expect(200)).body.profile.id).toBe(saved.id);

    // Hidden from everyone: the page, and the directory.
    await http().get('/api/partners/lens-and-light-studio').expect(404);
    expect((await http().get('/api/partners').expect(200)).body.partners).toEqual([]);
    await http().get('/api/partners/me').expect(401);
  });

  it('follows the name while hidden, numbers a clash, and is fixed once live', async () => {
    await as(anu).put('/partners/me', studio({ studioName: 'Frame Stories' })).expect(200);
    expect((await as(anu).get('/partners/me').expect(200)).body.profile.slug).toBe('frame-stories');
    // Another photographer with the same name gets a number.
    const other = (await as(biju).put('/partners/me', studio({ studioName: 'Frame Stories', district: 'Thrissur', services: ['videography'] })).expect(200)).body;
    expect(other.slug).toBe('frame-stories-2');
    await as(anu).put('/partners/me', studio({ studioName: 'Lens & Light Studio' })).expect(200);

    const id = (await as(anu).get('/partners/me').expect(200)).body.profile.id;
    await as(admin).post(`/admin/photographers/${id}/approve`).expect(200);
    await as(anu).put('/partners/me', studio({ studioName: 'A New Name' })).expect(200);
    const me = (await as(anu).get('/partners/me').expect(200)).body.profile;
    expect(me).toMatchObject({ slug: 'lens-and-light-studio', studioName: 'A New Name', status: 'live' });
    await as(anu).put('/partners/me', studio()).expect(200);
  });

  it('shows a live profile to everyone and lists it in the directory, until it is hidden again', async () => {
    const page = (await http().get('/api/partners/lens-and-light-studio').expect(200)).body;
    expect(page).toMatchObject({
      studioName: 'Lens & Light Studio',
      phone: '+91 98470 12345',
      packages: [{ name: 'Wedding day', price: '₹45,000' }],
      videos: ['https://www.youtube.com/watch?v=abc123'],
      instagram: 'https://instagram.com/lensandlight',
    });
    // Nothing that identifies the account: no id, status or email.
    expect(page.id).toBeUndefined();
    expect(page.status).toBeUndefined();
    expect(JSON.stringify(page)).not.toContain('anu.photos');

    const listed = (await http().get('/api/partners').expect(200)).body.partners;
    expect(listed.map((p: { slug: string }) => p.slug)).toEqual(['lens-and-light-studio']);

    const id = (await as(anu).get('/partners/me').expect(200)).body.profile.id;
    await as(admin).post(`/admin/photographers/${id}/hide`).expect(200);
    await http().get('/api/partners/lens-and-light-studio').expect(404);
    expect((await http().get('/api/partners').expect(200)).body.partners).toEqual([]);
    await as(admin).post(`/admin/photographers/${id}/approve`).expect(200);
    await http().get('/api/partners/lens-and-light-studio').expect(200);
  });

  it('filters the directory by district, service and a word', async () => {
    const bijuId = (await as(biju).get('/partners/me').expect(200)).body.profile.id;
    await as(admin).post(`/admin/photographers/${bijuId}/approve`).expect(200);
    const slugs = async (qs: string) =>
      (await http().get(`/api/partners${qs}`).expect(200)).body.partners.map((p: { slug: string }) => p.slug).sort();
    expect(await slugs('')).toEqual(['frame-stories-2', 'lens-and-light-studio']);
    expect(await slugs('?district=Thrissur')).toEqual(['frame-stories-2']);
    expect(await slugs('?service=drone')).toEqual(['lens-and-light-studio']);
    expect(await slugs('?service=videography&district=Thrissur')).toEqual(['frame-stories-2']);
    expect(await slugs('?service=videography&district=Ernakulam')).toEqual([]);
    expect(await slugs('?q=aluva')).toEqual(['frame-stories-2', 'lens-and-light-studio']);
    expect(await slugs('?q=LENS')).toEqual(['lens-and-light-studio']);
    expect(await slugs('?q=%25')).toEqual([]);
    await http().get('/api/partners?district=Mars').expect(400);
    await http().get('/api/partners?service=magic').expect(400);
  });

  it('checks what a photographer enters', async () => {
    const bad = async (over: object) => (await as(nobody).put('/partners/me', studio(over)).expect(400)).body.message as string[];
    expect(await bad({ studioName: 'x' })).toEqual(['studioName: Enter the studio name']);
    expect(await bad({ district: 'Mars' })).toHaveLength(1);
    expect(await bad({ services: ['drone', 'drone'] })).toHaveLength(1);
    expect(await bad({ services: ['magic'] })).toHaveLength(1);
    expect(await bad({ videos: ['https://evil.example/x'] })).toHaveLength(1);
    expect(await bad({ videos: ['http://youtube.com/watch?v=1'] })).toHaveLength(1);
    expect(await bad({ videos: ['https://youtube.com.evil.example/x'] })).toHaveLength(1);
    expect(await bad({ instagram: 'https://facebook.com/x' })).toHaveLength(1);
    expect(await bad({ instagram: 'javascript:alert(1)' })).toHaveLength(1);
    expect(await bad({ website: 'http://insecure.example' })).toHaveLength(1);
    expect(await bad({ website: 'javascript:alert(1)' })).toHaveLength(1);
    expect(await bad({ phone: 'call me' })).toHaveLength(1);
    expect(await bad({ packages: Array.from({ length: 7 }, (_, i) => ({ name: `P${i}` })) })).toHaveLength(1);
    expect(await bad({ status: 'live' })).toHaveLength(1);
    expect(await bad({ slug: 'my-own-address' })).toHaveLength(1);
    // Optional things may be left empty.
    await as(nobody).put('/partners/me', { studioName: 'Plain Studio', instagram: '', website: '', phone: '' }).expect(200);
    expect((await as(nobody).get('/partners/me').expect(200)).body.profile).toMatchObject({ instagram: null, website: null, phone: null });
  });

  it('takes a cover photo and a gallery, in several sizes, and lets the photographer remove them', async () => {
    const noProfile = await signIn('fresh.photos@gmail.com');
    await upload(noProfile, 'cover', 400);

    const cover = (await upload(anu, 'cover')).body;
    expect(cover).toMatchObject({ kind: 'cover', width: 800, height: 600 });
    await http().get(cover.urls.sm).expect(200).expect('Content-Type', /image\/webp/);

    // A new cover replaces the old one.
    const second = (await upload(anu, 'cover')).body;
    await http().get(cover.urls.sm).expect(404);
    const g1 = (await upload(anu, 'gallery')).body;
    const g2 = (await upload(anu, 'gallery')).body;

    const page = (await http().get('/api/partners/lens-and-light-studio').expect(200)).body;
    expect(page.cover.id).toBe(second.id);
    expect(page.gallery.map((p: { id: string }) => p.id)).toEqual([g1.id, g2.id]);
    expect((await http().get('/api/partners').expect(200)).body.partners.find((p: { slug: string }) => p.slug === 'lens-and-light-studio').cover.id).toBe(second.id);

    // Nobody else can remove them; the photographer can.
    await as(biju).delete(`/partners/me/photos/${g1.id}`).expect(404);
    await as(anu).delete(`/partners/me/photos/${g1.id}`).expect(204);
    await as(anu).delete(`/partners/me/photos/${g1.id}`).expect(404);
    await http().get(g1.urls.sm).expect(404);
    await upload(anu, 'gallery', 400, { extra: 'x' });
    await http().post('/api/partners/me/photos').set('Cookie', anu).field('kind', 'gallery').attach('file', Buffer.from('not a photo'), 'a.jpg').expect(415);
  });

  it('opens the admin area to the platform team alone', async () => {
    for (const cookie of [anu, nobody]) {
      await as(cookie).get('/admin/overview').expect(403);
      await as(cookie).get('/admin/photographers').expect(403);
      await as(cookie).post('/admin/photographers/00000000-0000-4000-8000-000000000000/approve').expect(403);
    }
    await http().get('/api/admin/overview').expect(401);

    const overview = (await as(admin).get('/admin/overview').expect(200)).body;
    expect(overview.photographers).toEqual({ total: 3, live: 2 });
    expect(overview.users).toBeGreaterThanOrEqual(4);
    const queue = (await as(admin).get('/admin/photographers').expect(200)).body.photographers;
    expect(queue.map((p: { email: string; status: string }) => [p.email, p.status]).sort()).toEqual([
      ['anu.photos@gmail.com', 'live'],
      ['biju.photos@gmail.com', 'live'],
      ['nobody@gmail.com', 'draft'],
    ]);
    await as(admin).post('/admin/photographers/00000000-0000-4000-8000-000000000000/approve').expect(404);
    await as(admin).post('/admin/photographers/not-a-uuid/approve').expect(400);
  });

  it('tells the web app who is on the platform team', async () => {
    expect((await as(admin).get('/auth/me').expect(200)).body.user.isAdmin).toBe(true);
    expect((await as(anu).get('/auth/me').expect(200)).body.user.isAdmin).toBe(false);
  });

});
