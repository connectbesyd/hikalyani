import type { INestApplication } from '@nestjs/common';
import { getDrizzleToken } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { Database } from '../src/db/database.js';
import { events } from '../src/db/schema.js';
import { createTestApp } from './support.js';

describe('Enquiries, crediting a photographer, and reviews', () => {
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
    delete: (url: string) => http().delete(`/api${url}`).set('Cookie', cookie),
  });
  const SLUG = 'frame-and-focus';
  let profileId: string;

  /** A wedding of the host's, dated as asked, published unless told otherwise. */
  const newEvent = async (date: string, publish = true) => {
    const ev = (await as(host).post('/events', { type: 'wedding' }).expect(201)).body;
    await as(host).patch(`/events/${ev.id}`, { name1: 'Revanth', name2: 'Athira' }).expect(200);
    await as(host).patch(`/events/${ev.id}/functions/${ev.functions[0].id}`, { date }).expect(200);
    if (publish) await app.get<Database>(getDrizzleToken()).update(events).set({ status: 'published' }).where(eq(events.id, ev.id));
    return ev.id as string;
  };
  const enquiry = (over: object = {}) => ({ name: 'Anu Thomas', phone: '+91 98470 12345', message: 'Are you free on 24 January?', eventDate: '2027-01-24', ...over });

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    admin = await t.signIn('admin@example.com');
    photographer = await t.signIn('focus.photos@gmail.com');
    host = await t.signIn('engage-host@gmail.com');
    stranger = await t.signIn('engage-stranger@gmail.com');
    profileId = (await as(photographer).put('/partners/me', { studioName: 'Frame and Focus', district: 'Kottayam' }).expect(200)).body.id;
  });
  afterAll(() => app.close());

  describe('enquiries', () => {
    it('are refused while the page is hidden, and work once it is live', async () => {
      await http().post(`/api/partners/${SLUG}/enquiries`).send(enquiry()).expect(404);
      await as(admin).post(`/admin/photographers/${profileId}/approve`).expect(200);
      expect((await http().post(`/api/partners/${SLUG}/enquiries`).send(enquiry()).expect(201)).body).toEqual({ received: true });
    });

    it('reach only the photographer, who can mark them read and delete them', async () => {
      await http().post(`/api/partners/${SLUG}/enquiries`).send(enquiry({ name: 'Biju', eventDate: '' })).expect(201);
      const list = (await as(photographer).get('/partners/me/enquiries').expect(200)).body;
      expect(list.unread).toBe(2);
      expect(list.enquiries.map((e: { name: string }) => e.name)).toEqual(['Biju', 'Anu Thomas']);
      expect(list.enquiries[0]).toMatchObject({ phone: '+91 98470 12345', eventDate: null, status: 'new' });
      expect(list.enquiries[1].eventDate).toBe('2027-01-24');

      const id = list.enquiries[0].id;
      expect((await as(photographer).patch(`/partners/me/enquiries/${id}`, { status: 'read' }).expect(200)).body.status).toBe('read');
      expect((await as(photographer).get('/partners/me/enquiries').expect(200)).body.unread).toBe(1);
      await as(photographer).patch(`/partners/me/enquiries/${id}`, { status: 'archived' }).expect(400);

      // Nobody else sees or changes them; a visitor is signed out.
      expect((await as(host).get('/partners/me/enquiries').expect(404)).body.message).toMatch(/no photographer page/);
      await as(host).delete(`/partners/me/enquiries/${id}`).expect(404);
      await http().get('/api/partners/me/enquiries').expect(401);
      // The public page never shows them.
      expect(JSON.stringify((await http().get(`/api/partners/${SLUG}`).expect(200)).body)).not.toContain('98470');

      await as(photographer).delete(`/partners/me/enquiries/${id}`).expect(204);
      await as(photographer).delete(`/partners/me/enquiries/${id}`).expect(404);
    });

    it('are checked, and a bot gets an answer but nothing is kept', async () => {
      const bad = async (over: object) => (await http().post(`/api/partners/${SLUG}/enquiries`).send(enquiry(over)).expect(400)).body.message as string[];
      expect(await bad({ name: '  ' })).toHaveLength(1);
      expect(await bad({ phone: 'call me' })).toHaveLength(1);
      expect(await bad({ message: '' })).toHaveLength(1);
      expect(await bad({ message: 'x'.repeat(1001) })).toHaveLength(1);
      expect(await bad({ eventDate: 'next month' })).toHaveLength(1);
      expect(await bad({ status: 'read' })).toHaveLength(1);
      const before = (await as(photographer).get('/partners/me/enquiries').expect(200)).body.enquiries.length;
      await http().post(`/api/partners/${SLUG}/enquiries`).send(enquiry({ website: 'http://spam.example' })).expect(201);
      expect((await as(photographer).get('/partners/me/enquiries').expect(200)).body.enquiries).toHaveLength(before);
    });
  });

  describe('crediting a photographer on an event', () => {
    it('needs the photographer to accept before it shows on the invitation', async () => {
      const id = await newEvent('2027-01-24');
      expect((await as(host).get(`/events/${id}/photographer`).expect(200)).body).toMatchObject({ photographer: null, canReview: false });

      const credited = (await as(host).put(`/events/${id}/photographer`, { slug: SLUG }).expect(200)).body;
      expect(credited.photographer).toEqual({ slug: SLUG, studioName: 'Frame and Focus', district: 'Kottayam', status: 'pending' });

      // Not on the public invitation yet. The invitation's address comes from the event's link.
      const path = (await as(host).get(`/events/${id}/link`).expect(200)).body.path.slice(1);
      expect((await http().get(`/api/invites/${path}`).expect(200)).body.photographer).toBeNull();

      const requests = (await as(photographer).get('/partners/me/requests').expect(200)).body.requests;
      expect(requests).toEqual([
        { eventId: id, title: 'Revanth weds Athira', firstDate: '2027-01-24', status: 'pending', albumUrl: null, streamUrl: null, streamStartsAt: null },
      ]);

      await as(photographer).post(`/partners/me/requests/${id}/accept`).expect(204);
      expect((await http().get(`/api/invites/${path}`).expect(200)).body.photographer).toEqual({ studioName: 'Frame and Focus', slug: SLUG });

      // Declining takes it off again; a different photographer starts again.
      await as(photographer).post(`/partners/me/requests/${id}/decline`).expect(204);
      expect((await http().get(`/api/invites/${path}`).expect(200)).body.photographer).toBeNull();
      await as(photographer).post(`/partners/me/requests/${id}/accept`).expect(204);
      await as(host).put(`/events/${id}/photographer`, { slug: SLUG }).expect(200); // same photographer: answer kept
      expect((await as(host).get(`/events/${id}/photographer`).expect(200)).body.photographer.status).toBe('accepted');

      expect((await as(host).delete(`/events/${id}/photographer`).expect(200)).body.photographer).toBeNull();
      expect((await as(photographer).get('/partners/me/requests').expect(200)).body.requests).toEqual([]);
      await as(photographer).post(`/partners/me/requests/${id}/accept`).expect(404);
    });

    it('only names photographers who are listed, and only for the host', async () => {
      const id = await newEvent('2027-02-01');
      await as(host).put(`/events/${id}/photographer`, { slug: 'nobody-here' }).expect(404);
      await as(host).put(`/events/${id}/photographer`, { slug: 'Not A Slug' }).expect(400);
      // A hidden photographer cannot be credited.
      await as(admin).post(`/admin/photographers/${profileId}/hide`).expect(200);
      await as(host).put(`/events/${id}/photographer`, { slug: SLUG }).expect(404);
      await as(admin).post(`/admin/photographers/${profileId}/approve`).expect(200);

      await as(stranger).put(`/events/${id}/photographer`, { slug: SLUG }).expect(404);
      await as(stranger).get(`/events/${id}/photographer`).expect(404);
      await as(stranger).delete(`/events/${id}/photographer`).expect(404);
      await http().get(`/api/events/${id}/photographer`).expect(401);
      // A photographer can only answer for events that name them.
      await as(photographer).post(`/partners/me/requests/${id}/accept`).expect(404);
    });
  });

  describe('reviews', () => {
    it('wait for the photographer to accept, a published invitation and an event that has happened', async () => {
      const upcoming = await newEvent('2099-01-01');
      const review = (id: string) => as(host).put(`/events/${id}/photographer/review`, { rating: 5, comment: 'Wonderful' });
      expect((await review(upcoming).expect(403)).body.message).toMatch(/credit your photographer first/i);

      await as(host).put(`/events/${upcoming}/photographer`, { slug: SLUG }).expect(200);
      expect((await review(upcoming).expect(403)).body.message).toMatch(/accepted/);
      await as(photographer).post(`/partners/me/requests/${upcoming}/accept`).expect(204);
      expect((await review(upcoming).expect(403)).body.message).toMatch(/after the event has happened/);
      expect((await as(host).get(`/events/${upcoming}/photographer`).expect(200)).body).toMatchObject({ canReview: false, reviewNote: expect.stringMatching(/after the event/) });

      const draft = await newEvent('2020-01-01', false);
      await as(host).put(`/events/${draft}/photographer`, { slug: SLUG }).expect(200);
      await as(photographer).post(`/partners/me/requests/${draft}/accept`).expect(204);
      expect((await review(draft).expect(403)).body.message).toMatch(/published/);
      await as(stranger).put(`/events/${draft}/photographer/review`, { rating: 1 }).expect(404);
    });

    it('are written once per event, shown on the photographer\'s page, and averaged', async () => {
      const past = await newEvent('2020-06-01');
      await as(host).put(`/events/${past}/photographer`, { slug: SLUG }).expect(200);
      await as(photographer).post(`/partners/me/requests/${past}/accept`).expect(204);
      expect((await as(host).get(`/events/${past}/photographer`).expect(200)).body).toMatchObject({ canReview: true, reviewNote: null, review: null });

      for (const bad of [{ rating: 0 }, { rating: 6 }, { rating: 4.5 }, { rating: '5' }, { rating: 5, comment: 'x'.repeat(601) }, { rating: 5, extra: 1 }]) {
        await as(host).put(`/events/${past}/photographer/review`, bad).expect(400);
      }
      const first = (await as(host).put(`/events/${past}/photographer/review`, { rating: 4, comment: 'Lovely photos, a little late.' }).expect(200)).body;
      expect(first.review).toEqual({ rating: 4, comment: 'Lovely photos, a little late.' });
      // Writing again edits the same review.
      await as(host).put(`/events/${past}/photographer/review`, { rating: 5, comment: 'Lovely photos.' }).expect(200);

      const page = (await http().get(`/api/partners/${SLUG}`).expect(200)).body;
      expect(page.reviews).toMatchObject({ average: 5, count: 1, items: [{ rating: 5, comment: 'Lovely photos.', by: 'Revanth weds Athira' }] });
      // Who wrote it is not shown beyond the event's name.
      expect(JSON.stringify(page)).not.toContain('engage-host');

      const other = await newEvent('2020-07-01');
      await as(host).put(`/events/${other}/photographer`, { slug: SLUG }).expect(200);
      await as(photographer).post(`/partners/me/requests/${other}/accept`).expect(204);
      await as(host).put(`/events/${other}/photographer/review`, { rating: 2 }).expect(200);
      const both = (await http().get(`/api/partners/${SLUG}`).expect(200)).body.reviews;
      expect(both).toMatchObject({ average: 3.5, count: 2 });

      const card = (await http().get('/api/partners').expect(200)).body.partners.find((p: { slug: string }) => p.slug === SLUG);
      expect(card.rating).toEqual({ average: 3.5, count: 2 });
    });

    it('stay when the event is deleted, and the team can hide one', async () => {
      const gone = await newEvent('2020-08-01');
      await as(host).put(`/events/${gone}/photographer`, { slug: SLUG }).expect(200);
      await as(photographer).post(`/partners/me/requests/${gone}/accept`).expect(204);
      await as(host).put(`/events/${gone}/photographer/review`, { rating: 1, comment: 'Unfair' }).expect(200);
      await as(host).delete(`/events/${gone}`).expect(204);
      expect((await http().get(`/api/partners/${SLUG}`).expect(200)).body.reviews.count).toBe(3);

      // Only the team moderates.
      await as(photographer).get('/admin/reviews').expect(403);
      const all = (await as(admin).get('/admin/reviews').expect(200)).body.reviews;
      const unfair = all.find((r: { comment: string }) => r.comment === 'Unfair');
      expect(unfair).toMatchObject({ studioName: 'Frame and Focus', rating: 1, by: 'Revanth weds Athira', status: 'shown' });
      await as(photographer).post(`/admin/reviews/${unfair.id}/hide`).expect(403);
      await as(admin).post(`/admin/reviews/${unfair.id}/hide`).expect(200);
      expect((await http().get(`/api/partners/${SLUG}`).expect(200)).body.reviews).toMatchObject({ count: 2, average: 3.5 });
      await as(admin).post(`/admin/reviews/${unfair.id}/show`).expect(200);
      expect((await http().get(`/api/partners/${SLUG}`).expect(200)).body.reviews.count).toBe(3);
      await as(admin).post('/admin/reviews/00000000-0000-4000-8000-000000000000/hide').expect(404);
    });
  });
});
