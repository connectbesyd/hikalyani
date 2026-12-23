import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createTestApp } from './support.js';

describe('C1-C3, C5, C16: creating an invitation', () => {
  let app: INestApplication<App>;
  let host: string; // session cookie
  let other: string;

  const as = (cookie: string) => ({
    get: (url: string) => request(app.getHttpServer()).get(`/api${url}`).set('Cookie', cookie),
    post: (url: string, body: object = {}) =>
      request(app.getHttpServer()).post(`/api${url}`).set('Cookie', cookie).send(body),
    patch: (url: string, body: object) =>
      request(app.getHttpServer()).patch(`/api${url}`).set('Cookie', cookie).send(body),
    delete: (url: string) => request(app.getHttpServer()).delete(`/api${url}`).set('Cookie', cookie),
  });

  const newEvent = async (type = 'wedding') => (await as(host).post('/events', { type }).expect(201)).body;

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    host = await t.signIn('host@example.com');
    other = await t.signIn('other@example.com');
  });

  afterAll(() => app.close());

  it('creates a draft with one function named after the type', async () => {
    const event = await newEvent('wedding');
    expect(event).toMatchObject({
      type: 'wedding',
      typeLabel: 'Wedding',
      status: 'draft',
      title: 'Wedding',
      timezone: 'Asia/Kolkata',
    });
    expect(event.functions).toHaveLength(1);
    expect(event.functions[0]).toMatchObject({ name: 'Wedding', date: null, venueName: null });
  });

  it('starts a wedding with the functions the host ticked, in the order they happen', async () => {
    const res = await as(host).post('/events', { type: 'wedding', functions: ['reception', 'haldi', 'wedding'] }).expect(201);
    expect(res.body.functions.map((f: { name: string }) => f.name)).toEqual(['Haldi', 'Wedding', 'Reception']);
    const again = await as(host).get(`/events/${res.body.id}`).expect(200);
    expect(again.body.functions.map((f: { name: string }) => f.name)).toEqual(['Haldi', 'Wedding', 'Reception']);
  });

  it('refuses function choices that make no sense', async () => {
    await as(host).post('/events', { type: 'wedding', functions: [] }).expect(400);
    await as(host).post('/events', { type: 'wedding', functions: ['party'] }).expect(400);
    await as(host).post('/events', { type: 'wedding', functions: ['haldi', 'haldi'] }).expect(400);
    const res = await as(host).post('/events', { type: 'housewarming', functions: ['haldi'] }).expect(400);
    expect(res.body.message).toEqual(['functions: Only a wedding has functions to choose']);
  });

  it('autosaves details field by field and builds the title from the names', async () => {
    const { id } = await newEvent('wedding');
    await as(host).patch(`/events/${id}`, { name1: '  Revanth ' }).expect(200);
    const saved = await as(host)
      .patch(`/events/${id}`, {
        name2: 'Athira',
        welcomeLine: 'With the blessings of our families',
        message: 'We joyfully invite you to our wedding.',
        replyBy: '2027-01-10',
        contactPhone: '+91 98470 12345',
      })
      .expect(200);

    expect(saved.body).toMatchObject({
      name1: 'Revanth',
      name2: 'Athira',
      title: 'Revanth weds Athira',
      replyBy: '2027-01-10',
    });

    // Clearing a field stores null.
    const cleared = await as(host).patch(`/events/${id}`, { welcomeLine: '' }).expect(200);
    expect(cleared.body.welcomeLine).toBeNull();
    expect(cleared.body.message).toBe('We joyfully invite you to our wedding.');
  });

  it.each([
    ['housewarming', 'Thomas family', 'Thomas family'],
    ['other', "Anu's 1st Birthday", "Anu's 1st Birthday"],
  ])('titles a %s with one name', async (type, name, title) => {
    const { id } = await newEvent(type);
    const res = await as(host).patch(`/events/${id}`, { name1: name }).expect(200);
    expect(res.body.title).toBe(title);
  });

  it('rejects invalid details', async () => {
    const { id } = await newEvent();
    await as(host).patch(`/events/${id}`, { replyBy: '2027-02-30' }).expect(400);
    await as(host).patch(`/events/${id}`, { contactPhone: 'call me' }).expect(400);
    await as(host).patch(`/events/${id}`, { name1: 'x'.repeat(61) }).expect(400);
    await as(host).patch(`/events/${id}`, { type: 'party' }).expect(400);
    await as(host).patch(`/events/${id}`, { status: 'published' }).expect(400); // not settable here
    await as(host).post('/events', { type: 'party' }).expect(400);
    // Removed from the picker; these are created as "Other" now.
    await as(host).post('/events', { type: 'birthday' }).expect(400);
    await as(host).post('/events', { type: 'reception' }).expect(400); // a function of a wedding now
  });

  it('adds, edits and removes functions, each with its own date, time and venue', async () => {
    const event = await newEvent('wedding');
    const betrothalId = event.functions[0].id;
    await as(host).patch(`/events/${event.id}/functions/${betrothalId}`, { name: 'Betrothal' }).expect(200);

    const added = await as(host).post(`/events/${event.id}/functions`, { name: 'Wedding' }).expect(201);
    const updated = await as(host)
      .patch(`/events/${event.id}/functions/${added.body.id}`, {
        date: '2027-01-24',
        startTime: '10:15',
        endTime: '12:30',
        venueName: "St. Mary's Church",
        venueAddress: 'Kuravilangad, Kottayam',
        mapsUrl: 'https://maps.app.goo.gl/abc123',
      })
      .expect(200);
    expect(updated.body).toMatchObject({ date: '2027-01-24', startTime: '10:15', venueName: "St. Mary's Church" });

    const full = await as(host).get(`/events/${event.id}`).expect(200);
    expect(full.body.functions.map((f: { name: string }) => f.name)).toEqual(['Betrothal', 'Wedding']);

    await as(host).delete(`/events/${event.id}/functions/${betrothalId}`).expect(204);
    const after = await as(host).get(`/events/${event.id}`).expect(200);
    expect(after.body.functions).toHaveLength(1);

    // The last function can't be removed.
    await as(host).delete(`/events/${event.id}/functions/${added.body.id}`).expect(409);
  });

  it('accepts only Google Maps links, and valid times', async () => {
    const event = await newEvent();
    const fn = `/events/${event.id}/functions/${event.functions[0].id}`;
    for (const ok of [
      'https://maps.app.goo.gl/xyz',
      'https://www.google.com/maps/place/Lulu+Mall',
      'https://goo.gl/maps/abc',
      'https://maps.google.com/?q=9.98,76.28',
    ]) {
      await as(host).patch(fn, { mapsUrl: ok }).expect(200);
    }
    for (const bad of ['http://maps.app.goo.gl/xyz', 'https://evil.example/maps', 'https://www.google.com/search?q=x', 'not a url']) {
      await as(host).patch(fn, { mapsUrl: bad }).expect(400);
    }
    await as(host).patch(fn, { startTime: '25:00' }).expect(400);
    await as(host).patch(fn, { date: '24-01-2027' }).expect(400);
  });

  it("lists only the host's own events, newest edit first, with the first date", async () => {
    const t = await createTestApp();
    try {
      const me = await t.signIn('lister@example.com');
      const http = () => request(t.app.getHttpServer());
      const a = (await http().post('/api/events').set('Cookie', me).send({ type: 'housewarming' }).expect(201)).body;
      const b = (await http().post('/api/events').set('Cookie', me).send({ type: 'wedding' }).expect(201)).body;
      await http()
        .patch(`/api/events/${a.id}/functions/${a.functions[0].id}`)
        .set('Cookie', me)
        .send({ date: '2027-03-01' })
        .expect(200);

      const list = await http().get('/api/events').set('Cookie', me).expect(200);
      expect(list.body.events.map((e: { id: string }) => e.id)).toEqual([a.id, b.id]);
      expect(list.body.events[0]).toMatchObject({ title: 'Housewarming', firstDate: '2027-03-01', status: 'draft' });
      expect(list.body.events[0].counts).toEqual({ replies: 0, attending: 0, notAttending: 0, peopleComing: 0, veg: 0, nonVeg: 0, guests: 0, people: 0, invited: 0, tasksDue: 0 });
    } finally {
      await t.app.close();
    }
  });

  it("another user can't see, edit or delete the event (404, not 403)", async () => {
    const event = await newEvent();
    const fn = `/events/${event.id}/functions/${event.functions[0].id}`;
    await as(other).get(`/events/${event.id}`).expect(404);
    await as(other).patch(`/events/${event.id}`, { name1: 'Hacked' }).expect(404);
    await as(other).post(`/events/${event.id}/functions`, { name: 'Extra' }).expect(404);
    await as(other).patch(fn, { venueName: 'Hacked' }).expect(404);
    await as(other).delete(fn).expect(404);
    await as(other).delete(`/events/${event.id}`).expect(404);
    const list = await as(other).get('/events').expect(200);
    expect(list.body.events.map((e: { id: string }) => e.id)).not.toContain(event.id);

    const mine = await as(host).get(`/events/${event.id}`).expect(200);
    expect(mine.body.name1).toBeNull();
  });

  it('deletes an event with its functions', async () => {
    const event = await newEvent();
    await as(host).delete(`/events/${event.id}`).expect(204);
    await as(host).get(`/events/${event.id}`).expect(404);
  });

  it('needs a signed-in user, and a valid id', async () => {
    await request(app.getHttpServer()).get('/api/events').expect(401);
    await request(app.getHttpServer()).post('/api/events').send({ type: 'wedding' }).expect(401);
    await as(host).get('/events/not-a-uuid').expect(400);
    await as(host).get('/events/7b0c6f0e-6c3a-4c55-9a43-5d3c1f0b7a11').expect(404);
  });
});
