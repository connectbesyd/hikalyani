import { createHmac } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { RazorpayClient } from '../src/payments/razorpay.client.js';
import { createTestApp } from './support.js';

const KEY_SECRET = 'test_key_secret';
const WEBHOOK_SECRET = 'test_webhook_secret';
const sign = (secret: string, data: string | Buffer) => createHmac('sha256', secret).update(data).digest('hex');

/** Razorpay stand-in: hands out order ids and remembers what it was asked for. */
class FakeRazorpay extends RazorpayClient {
  readonly orders: { amount: number; currency: string; notes: Record<string, string> }[] = [];
  async createOrder(input: { amount: number; currency: string; receipt: string; notes: Record<string, string> }) {
    this.orders.push(input);
    return { id: `order_${this.orders.length}`, amount: input.amount, currency: input.currency };
  }
}

describe('Paying to publish', () => {
  let app: INestApplication<App>;
  let host: string;
  let other: string;
  const razorpay = new FakeRazorpay();

  const as = (cookie: string) => ({
    get: (url: string) => request(app.getHttpServer()).get(`/api${url}`).set('Cookie', cookie),
    post: (url: string, body: object = {}) => request(app.getHttpServer()).post(`/api${url}`).set('Cookie', cookie).send(body),
    patch: (url: string, body: object) => request(app.getHttpServer()).patch(`/api${url}`).set('Cookie', cookie).send(body),
  });

  /** A wedding ready to publish: names and a dated function. */
  const readyEvent = async () => {
    const event = (await as(host).post('/events', { type: 'wedding', functions: ['wedding'] }).expect(201)).body;
    await as(host).patch(`/events/${event.id}`, { name1: 'Revanth', name2: 'Athira' }).expect(200);
    await as(host).patch(`/events/${event.id}/functions/${event.functions[0].id}`, { date: '2027-01-24' }).expect(200);
    return event.id as string;
  };

  const webhook = (payload: object, secret = WEBHOOK_SECRET, signature?: string) => {
    const body = JSON.stringify(payload);
    return request(app.getHttpServer())
      .post('/api/payments/webhook')
      .set('content-type', 'application/json')
      .set('x-razorpay-signature', signature ?? sign(secret, body))
      .send(body);
  };

  beforeAll(async () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_test_abc123';
    process.env.RAZORPAY_KEY_SECRET = KEY_SECRET;
    process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
    const t = await createTestApp({ razorpay });
    app = t.app;
    host = await t.signIn('host@example.com');
    other = await t.signIn('other@example.com');
  });
  afterAll(async () => {
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    await app.close();
  });

  it('blocks publishing until the invitation is paid for', async () => {
    const id = await readyEvent();
    const state = (await as(host).get(`/events/${id}/publish`).expect(200)).body;
    expect(state.canPublish).toBe(false);
    expect(state.payment).toEqual({ required: true, paid: false, amount: 24900, currency: 'INR', testMode: true });
    const res = await as(host).post(`/events/${id}/publish`).expect(402);
    expect(JSON.stringify(res.body)).toMatch(/pay/i);
  });

  it('creates an order for the price we set, reusing it until it is paid', async () => {
    const id = await readyEvent();
    const first = (await as(host).post(`/events/${id}/payment/order`).expect(200)).body;
    expect(first).toMatchObject({ orderId: expect.stringMatching(/^order_/), amount: 24900, currency: 'INR', keyId: 'rzp_test_abc123' });
    expect(razorpay.orders.at(-1)).toMatchObject({ amount: 24900, currency: 'INR', notes: { eventId: id } });
    const again = (await as(host).post(`/events/${id}/payment/order`).expect(200)).body;
    expect(again.orderId).toBe(first.orderId);
  });

  it('only lets the owner pay, and not for a stranger\'s event', async () => {
    const id = await readyEvent();
    await as(other).post(`/events/${id}/payment/order`).expect(404);
    await as(other).get(`/events/${id}/payment`).expect(404);
  });

  it('accepts a correctly signed payment, then lets the host publish', async () => {
    const id = await readyEvent();
    const { orderId } = (await as(host).post(`/events/${id}/payment/order`).expect(200)).body;
    const paymentId = 'pay_123';
    const paid = (
      await as(host)
        .post(`/events/${id}/payment/verify`, {
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: sign(KEY_SECRET, `${orderId}|${paymentId}`),
        })
        .expect(200)
    ).body;
    expect(paid.paid).toBe(true);
    expect((await as(host).get(`/events/${id}/publish`).expect(200)).body.canPublish).toBe(true);
    await as(host).post(`/events/${id}/publish`).expect(200);
    await as(host).post(`/events/${id}/payment/order`).expect(409); // nothing left to pay
  });

  it('refuses a forged or mismatched payment', async () => {
    const id = await readyEvent();
    const { orderId } = (await as(host).post(`/events/${id}/payment/order`).expect(200)).body;
    await as(host)
      .post(`/events/${id}/payment/verify`, { razorpay_order_id: orderId, razorpay_payment_id: 'pay_1', razorpay_signature: 'f'.repeat(64) })
      .expect(400);
    // A real signature for someone else's order does not unlock this event.
    const otherId = await readyEvent();
    const theirs = (await as(host).post(`/events/${otherId}/payment/order`).expect(200)).body.orderId;
    await as(host)
      .post(`/events/${id}/payment/verify`, {
        razorpay_order_id: theirs,
        razorpay_payment_id: 'pay_2',
        razorpay_signature: sign(KEY_SECRET, `${theirs}|pay_2`),
      })
      .expect(400);
    expect((await as(host).get(`/events/${id}/payment`).expect(200)).body.paid).toBe(false);
    await as(host).post(`/events/${id}/publish`).expect(402);
  });

  it('counts a payment from the webhook, even if the browser never reported it', async () => {
    const id = await readyEvent();
    const { orderId } = (await as(host).post(`/events/${id}/payment/order`).expect(200)).body;
    const event = { event: 'payment.captured', payload: { payment: { entity: { id: 'pay_w1', order_id: orderId, amount: 24900 } } } };
    await webhook(event).expect(200);
    await webhook(event).expect(200); // Razorpay may send it twice
    expect((await as(host).get(`/events/${id}/payment`).expect(200)).body.paid).toBe(true);
  });

  it('ignores a webhook with a wrong signature or the wrong amount', async () => {
    const id = await readyEvent();
    const { orderId } = (await as(host).post(`/events/${id}/payment/order`).expect(200)).body;
    const event = { event: 'payment.captured', payload: { payment: { entity: { id: 'pay_w2', order_id: orderId, amount: 24900 } } } };
    await webhook(event, WEBHOOK_SECRET, 'a'.repeat(64)).expect(400);
    await webhook(event, 'some other secret').expect(400);
    await webhook({ ...event, payload: { payment: { entity: { id: 'pay_w3', order_id: orderId, amount: 100 } } } }).expect(200);
    expect((await as(host).get(`/events/${id}/payment`).expect(200)).body.paid).toBe(false);
  });
});

describe('Publishing with payments switched off', () => {
  it('stays free', async () => {
    const t = await createTestApp();
    const host = await t.signIn('free@example.com');
    const as = (url: string, method: 'get' | 'post' | 'patch', body: object = {}) =>
      request(t.app.getHttpServer())[method](`/api${url}`).set('Cookie', host).send(method === 'get' ? undefined : body);
    const event = (await as('/events', 'post', { type: 'wedding', functions: ['wedding'] }).expect(201)).body;
    await as(`/events/${event.id}`, 'patch', { name1: 'A', name2: 'B' }).expect(200);
    await as(`/events/${event.id}/functions/${event.functions[0].id}`, 'patch', { date: '2027-02-01' }).expect(200);
    const state = (await as(`/events/${event.id}/publish`, 'get').expect(200)).body;
    expect(state.payment.required).toBe(false);
    expect(state.canPublish).toBe(true);
    await as(`/events/${event.id}/publish`, 'post').expect(200);
    await t.app.close();
  });
});
