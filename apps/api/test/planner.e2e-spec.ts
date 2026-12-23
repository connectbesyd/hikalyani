import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createTestApp } from './support.js';

describe('E18: the budget and the to-do list', () => {
  let app: INestApplication<App>;
  let host: string;
  let cohost: string;
  let stranger: string;
  const http = () => request(app.getHttpServer());
  const as = (cookie: string) => ({
    get: (url: string) => http().get(`/api${url}`).set('Cookie', cookie),
    put: (url: string, body: object = {}) => http().put(`/api${url}`).set('Cookie', cookie).send(body),
    post: (url: string, body: object = {}) => http().post(`/api${url}`).set('Cookie', cookie).send(body),
    patch: (url: string, body: object) => http().patch(`/api${url}`).set('Cookie', cookie).send(body),
    delete: (url: string) => http().delete(`/api${url}`).set('Cookie', cookie),
  });
  const newEvent = async (type = 'wedding') => (await as(host).post('/events', { type }).expect(201)).body.id as string;
  const day = (offset: number) => new Date(Date.now() + 5.5 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    host = await t.signIn('planner-host@gmail.com');
    cohost = await t.signIn('planner-cohost@gmail.com');
    stranger = await t.signIn('planner-stranger@gmail.com');
  });
  afterAll(() => app.close());

  describe('budget', () => {
    it('starts empty, takes a total, and adds up what is planned, paid and still to pay', async () => {
      const id = await newEvent();
      expect((await as(host).get(`/events/${id}/budget`).expect(200)).body).toEqual({
        total: null,
        expenses: [],
        summary: { planned: 0, paid: 0, toPay: 0, left: null, overBudget: false, byCategory: [] },
      });

      await as(host).put(`/events/${id}/budget`, { total: 1_000_000 }).expect(200);
      await as(host).post(`/events/${id}/budget/expenses`, { category: 'venue', title: 'Auditorium', vendor: 'Lulu', planned: 300_000, paid: 100_000, dueDate: '2027-01-10' }).expect(201);
      await as(host).post(`/events/${id}/budget/expenses`, { category: 'catering', title: 'Lunch for 500', planned: 400_000, paid: 50_000 }).expect(201);
      const after = (await as(host).post(`/events/${id}/budget/expenses`, { category: 'catering', title: 'Tea and snacks', planned: 20_000 }).expect(201)).body;

      expect(after.total).toBe(1_000_000);
      expect(after.expenses.map((e: { title: string; toPay: number }) => [e.title, e.toPay])).toEqual([
        ['Auditorium', 200_000],
        ['Lunch for 500', 350_000],
        ['Tea and snacks', 20_000],
      ]);
      expect(after.expenses[0]).toMatchObject({ vendor: 'Lulu', dueDate: '2027-01-10', notes: null });
      expect(after.summary).toEqual({
        planned: 720_000,
        paid: 150_000,
        toPay: 570_000,
        left: 280_000,
        overBudget: false,
        byCategory: [
          { category: 'venue', planned: 300_000, paid: 100_000 },
          { category: 'catering', planned: 420_000, paid: 50_000 },
        ],
      });
    });

    it('warns when planned costs pass the total, and counts an overpayment as nothing left to pay', async () => {
      const id = await newEvent();
      await as(host).put(`/events/${id}/budget`, { total: 100_000 }).expect(200);
      const over = (await as(host).post(`/events/${id}/budget/expenses`, { category: 'decor', title: 'Stage', planned: 150_000, paid: 160_000 }).expect(201)).body;
      expect(over.summary).toMatchObject({ planned: 150_000, paid: 160_000, toPay: 0, left: -50_000, overBudget: true });
      // Clearing the total removes the comparison.
      const cleared = (await as(host).put(`/events/${id}/budget`, { total: null }).expect(200)).body;
      expect(cleared.summary).toMatchObject({ left: null, overBudget: false });
    });

    it('edits and deletes an expense, changing only what is sent', async () => {
      const id = await newEvent();
      const added = (await as(host).post(`/events/${id}/budget/expenses`, { category: 'gifts', title: 'Return gifts', planned: 20_000 }).expect(201)).body;
      const expenseId = added.expenses[0].id;
      const paid = (await as(host).patch(`/events/${id}/budget/expenses/${expenseId}`, { paid: 5_000 }).expect(200)).body;
      expect(paid.expenses[0]).toMatchObject({ title: 'Return gifts', planned: 20_000, paid: 5_000, toPay: 15_000 });
      const renamed = (await as(host).patch(`/events/${id}/budget/expenses/${expenseId}`, { title: 'Gifts for guests', vendor: '' }).expect(200)).body;
      expect(renamed.expenses[0]).toMatchObject({ title: 'Gifts for guests', vendor: null, paid: 5_000 });
      expect((await as(host).delete(`/events/${id}/budget/expenses/${expenseId}`).expect(200)).body.expenses).toEqual([]);
      await as(host).delete(`/events/${id}/budget/expenses/${expenseId}`).expect(404);
      await as(host).patch(`/events/${id}/budget/expenses/${expenseId}`, { paid: 1 }).expect(404);
    });

    it('checks the numbers, categories and fields', async () => {
      const id = await newEvent();
      const url = `/events/${id}/budget/expenses`;
      const ok = { category: 'venue', title: 'Hall' };
      for (const bad of [
        { ...ok, title: '  ' },
        { ...ok, category: 'yacht' },
        { ...ok, planned: -1 },
        { ...ok, planned: 1.5 },
        { ...ok, planned: '100' },
        { ...ok, paid: 100_000_001 },
        { ...ok, dueDate: 'soon' },
        { ...ok, status: 'paid' },
        { title: 'No category' },
      ]) {
        await as(host).post(url, bad).expect(400);
      }
      await as(host).put(`/events/${id}/budget`, { total: -5 }).expect(400);
      await as(host).put(`/events/${id}/budget`, { total: 'lots' }).expect(400);
      expect((await as(host).post(url, { ...ok, planned: 0, dueDate: '' }).expect(201)).body.expenses[0]).toMatchObject({ planned: 0, paid: 0, dueDate: null });
    });

    it('is for the host and a co-host alone', async () => {
      const id = await newEvent();
      await as(host).post(`/events/${id}/cohosts`, { email: 'planner-cohost@gmail.com' }).expect(201);
      const added = (await as(cohost).post(`/events/${id}/budget/expenses`, { category: 'venue', title: 'Hall', planned: 1000 }).expect(201)).body;
      await as(cohost).put(`/events/${id}/budget`, { total: 5000 }).expect(200);

      await as(stranger).get(`/events/${id}/budget`).expect(404);
      await as(stranger).put(`/events/${id}/budget`, { total: 1 }).expect(404);
      await as(stranger).post(`/events/${id}/budget/expenses`, { category: 'venue', title: 'x' }).expect(404);
      await as(stranger).patch(`/events/${id}/budget/expenses/${added.expenses[0].id}`, { paid: 1 }).expect(404);
      await as(stranger).delete(`/events/${id}/budget/expenses/${added.expenses[0].id}`).expect(404);
      await http().get(`/api/events/${id}/budget`).expect(401);
      expect((await as(host).get(`/events/${id}/budget`).expect(200)).body.total).toBe(5000);
    });
  });

  describe('to-do list', () => {
    it('adds, finishes, edits and deletes tasks, open ones first', async () => {
      const id = await newEvent();
      expect((await as(host).get(`/events/${id}/tasks`).expect(200)).body).toEqual({ tasks: [], counts: { open: 0, done: 0, needAttention: 0 } });

      await as(host).post(`/events/${id}/tasks`, { title: 'Book the caterer', dueDate: '2099-01-01' }).expect(201);
      const list = (await as(host).post(`/events/${id}/tasks`, { title: 'Order flowers', notes: 'Jasmine', dueDate: '2099-02-01' }).expect(201)).body;
      expect(list.tasks.map((t: { title: string }) => t.title)).toEqual(['Book the caterer', 'Order flowers']);
      expect(list.tasks[1]).toMatchObject({ notes: 'Jasmine', done: false, attention: null });

      const first = list.tasks[0].id;
      const done = (await as(host).patch(`/events/${id}/tasks/${first}`, { done: true }).expect(200)).body;
      expect(done.counts).toEqual({ open: 1, done: 1, needAttention: 0 });
      // Finished tasks sink to the bottom.
      expect(done.tasks.map((t: { title: string }) => t.title)).toEqual(['Order flowers', 'Book the caterer']);
      expect((await as(host).patch(`/events/${id}/tasks/${first}`, { done: false, title: 'Book the caterer and tasting' }).expect(200)).body.tasks.map((t: { title: string; done: boolean }) => [t.title, t.done])).toEqual([
        ['Book the caterer and tasting', false],
        ['Order flowers', false],
      ]);

      expect((await as(host).delete(`/events/${id}/tasks/${first}`).expect(200)).body.counts.open).toBe(1);
      await as(host).delete(`/events/${id}/tasks/${first}`).expect(404);
      await as(host).patch(`/events/${id}/tasks/${first}`, { done: true }).expect(404);
    });

    it('flags what needs the host now: late, due today, or a reminder whose time has come', async () => {
      const id = await newEvent();
      const add = (body: object) => as(host).post(`/events/${id}/tasks`, body).expect(201);
      await add({ title: 'Late one', dueDate: day(-3) });
      await add({ title: 'Today one', dueDate: day(0) });
      await add({ title: 'Reminder came', remindAt: new Date(Date.now() - 3_600_000).toISOString() });
      await add({ title: 'Reminder later', remindAt: new Date(Date.now() + 86_400_000).toISOString() });
      await add({ title: 'Due next week', dueDate: day(7) });
      const finished = (await add({ title: 'Late but done', dueDate: day(-9) })).body.tasks.find((t: { title: string }) => t.title === 'Late but done');
      const list = (await as(host).patch(`/events/${id}/tasks/${finished.id}`, { done: true }).expect(200)).body;

      const by = (title: string) => list.tasks.find((t: { title: string }) => t.title === title).attention;
      expect(by('Late one')).toBe('overdue');
      expect(by('Today one')).toBe('due-today');
      expect(by('Reminder came')).toBe('reminder');
      expect(by('Reminder later')).toBeNull();
      expect(by('Due next week')).toBeNull();
      expect(by('Late but done')).toBeNull();
      expect(list.counts).toEqual({ open: 5, done: 1, needAttention: 3 });
      // Soonest first, tasks without a date last.
      expect(list.tasks.slice(0, 5).map((t: { title: string }) => t.title)).toEqual(['Late one', 'Today one', 'Due next week', 'Reminder came', 'Reminder later']);

      // The events list shows how many need the host.
      const card = (await as(host).get('/events').expect(200)).body.events.find((e: { id: string }) => e.id === id);
      expect(card.counts.tasksDue).toBe(3);
    });

    it('takes a reminder time with its offset, and clears it', async () => {
      const id = await newEvent();
      const added = (await as(host).post(`/events/${id}/tasks`, { title: 'Call the priest', remindAt: '2027-01-20T09:00:00+05:30' }).expect(201)).body;
      expect(added.tasks[0].remindAt).toBe('2027-01-20T03:30:00.000Z');
      const cleared = (await as(host).patch(`/events/${id}/tasks/${added.tasks[0].id}`, { remindAt: '', dueDate: null }).expect(200)).body;
      expect(cleared.tasks[0]).toMatchObject({ remindAt: null, dueDate: null });
    });

    it('offers a starting checklist for the kind of event, without doubling up', async () => {
      const wedding = await newEvent('wedding');
      const first = (await as(host).post(`/events/${wedding}/tasks/suggested`).expect(200)).body;
      expect(first.tasks.length).toBeGreaterThan(8);
      expect(first.tasks.map((t: { title: string }) => t.title)).toContain('Book the photographer and videographer');
      // Again: nothing new; and a task they already wrote is not repeated.
      expect((await as(host).post(`/events/${wedding}/tasks/suggested`).expect(200)).body.tasks).toHaveLength(first.tasks.length);

      const house = await newEvent('housewarming');
      await as(host).post(`/events/${house}/tasks`, { title: 'book the priest' }).expect(201);
      const list = (await as(host).post(`/events/${house}/tasks/suggested`).expect(200)).body;
      expect(list.tasks.filter((t: { title: string }) => t.title.toLowerCase() === 'book the priest')).toHaveLength(1);
      expect(list.tasks.map((t: { title: string }) => t.title)).toContain('Fix the muhurtham');
    });

    it('checks tasks, and is for the host and a co-host alone', async () => {
      const id = await newEvent();
      for (const bad of [{ title: '  ' }, { title: 'x'.repeat(161) }, { title: 'x', dueDate: 'soon' }, { title: 'x', remindAt: '2027-01-20 9am' }, { title: 'x', done: true }, { title: 'x', extra: 1 }]) {
        await as(host).post(`/events/${id}/tasks`, bad).expect(400);
      }
      await as(host).post(`/events/${id}/cohosts`, { email: 'planner-cohost@gmail.com' }).expect(201);
      const task = (await as(cohost).post(`/events/${id}/tasks`, { title: 'Hire a band' }).expect(201)).body.tasks[0];

      await as(stranger).get(`/events/${id}/tasks`).expect(404);
      await as(stranger).post(`/events/${id}/tasks`, { title: 'x' }).expect(404);
      await as(stranger).post(`/events/${id}/tasks/suggested`).expect(404);
      await as(stranger).patch(`/events/${id}/tasks/${task.id}`, { done: true }).expect(404);
      await as(stranger).delete(`/events/${id}/tasks/${task.id}`).expect(404);
      await http().get(`/api/events/${id}/tasks`).expect(401);
    });

    it('goes with the event', async () => {
      const id = await newEvent();
      await as(host).post(`/events/${id}/tasks`, { title: 'x' }).expect(201);
      await as(host).post(`/events/${id}/budget/expenses`, { category: 'venue', title: 'y' }).expect(201);
      await as(host).delete(`/events/${id}`).expect(204);
      await as(host).get(`/events/${id}/tasks`).expect(404);
      await as(host).get(`/events/${id}/budget`).expect(404);
    });
  });
});
