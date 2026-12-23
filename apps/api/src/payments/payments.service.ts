import { createHmac, timingSafeEqual } from 'node:crypto';
import { BadRequestException, ConflictException, HttpException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { Clock } from '../common/clock.js';
import { PaymentsRepository } from './payments.repository.js';
import { RazorpayClient } from './razorpay.client.js';

/** What one event costs to publish, in paise. The amount is always set here, never by the browser. */
export const EVENT_PRICE_PAISE = 24900;

export interface PaymentState {
  /** False when no Razorpay keys are set: publishing is free. */
  required: boolean;
  paid: boolean;
  /** In paise. */
  amount: number;
  currency: 'INR';
  /** True with Razorpay test keys: no real money moves. */
  testMode: boolean;
}

export interface OrderView {
  orderId: string;
  amount: number;
  currency: string;
  /** The public key id the checkout popup needs. */
  keyId: string;
}

export interface VerifyInput {
  orderId: string;
  paymentId: string;
  signature: string;
}

/** Compares two hex signatures without leaking where they differ. */
export function sameSignature(expected: string, given: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

const hmac = (secret: string, data: string | Buffer) => createHmac('sha256', secret).update(data).digest('hex');

@Injectable()
export class PaymentsService {
  constructor(
    private readonly repo: PaymentsRepository,
    private readonly razorpay: RazorpayClient,
    private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  get enabled(): boolean {
    return this.config.razorpay !== null;
  }

  /** Publishing is allowed when payments are off, or this event has been paid for. */
  async canPublish(eventId: string): Promise<boolean> {
    return !this.enabled || (await this.repo.hasPaid(eventId));
  }

  async state(eventId: string): Promise<PaymentState> {
    return {
      required: this.enabled,
      paid: this.enabled ? await this.repo.hasPaid(eventId) : false,
      amount: EVENT_PRICE_PAISE,
      currency: 'INR',
      testMode: !!this.config.razorpay?.keyId.startsWith('rzp_test_'),
    };
  }

  async stateFor(userId: string, eventId: string): Promise<PaymentState> {
    await this.ownerOrThrow(userId, eventId);
    return this.state(eventId);
  }

  /** Step 1 of paying: an order at Razorpay, which the checkout popup then pays. */
  async createOrder(userId: string, eventId: string): Promise<OrderView> {
    const keys = this.config.razorpay;
    if (!keys) throw new BadRequestException('Payments are not switched on.');
    await this.ownerOrThrow(userId, eventId);
    if (await this.repo.hasPaid(eventId)) throw new ConflictException('This invitation is already paid for.');

    const open = await this.repo.openOrder(userId, eventId, EVENT_PRICE_PAISE);
    if (open) return { orderId: open.razorpayOrderId, amount: open.amount, currency: open.currency, keyId: keys.keyId };

    const order = await this.razorpay.createOrder({
      amount: EVENT_PRICE_PAISE,
      currency: 'INR',
      receipt: `ev_${eventId.slice(0, 8)}_${this.clock.now().getTime()}`,
      notes: { eventId, userId },
    });
    await this.repo.create({ kind: 'event', userId, eventId, amount: order.amount, currency: order.currency, razorpayOrderId: order.id });
    return { orderId: order.id, amount: order.amount, currency: order.currency, keyId: keys.keyId };
  }

  /**
   * Step 2: the browser reports the payment. Razorpay signs "order_id|payment_id" with our
   * secret; only a matching signature proves it, so a forged call changes nothing.
   */
  async verify(userId: string, eventId: string, input: VerifyInput): Promise<PaymentState> {
    const keys = this.config.razorpay;
    if (!keys) throw new BadRequestException('Payments are not switched on.');
    await this.ownerOrThrow(userId, eventId);
    const row = await this.repo.byOrderId(input.orderId);
    if (!row || row.eventId !== eventId || row.userId !== userId) throw new BadRequestException('That payment does not belong to this event.');
    if (!sameSignature(hmac(keys.keySecret, `${input.orderId}|${input.paymentId}`), input.signature)) {
      throw new BadRequestException('The payment could not be confirmed. If money was taken, it will show here shortly.');
    }
    await this.repo.markPaid(input.orderId, input.paymentId, this.clock.now());
    return this.state(eventId);
  }

  /**
   * Razorpay calls this by itself, so a payment still counts when the host closes the tab.
   * The body is signed with the webhook secret; anything unsigned or altered is refused.
   */
  async webhook(rawBody: Buffer | undefined, signature: string | undefined): Promise<void> {
    const secret = this.config.razorpay?.webhookSecret;
    if (!secret || !rawBody || !signature || !sameSignature(hmac(secret, rawBody), signature)) {
      throw new HttpException('Invalid signature', 400);
    }
    const event = JSON.parse(rawBody.toString('utf8')) as {
      event?: string;
      payload?: { payment?: { entity?: { id?: string; order_id?: string; amount?: number } } };
    };
    const payment = event.payload?.payment?.entity;
    if (!payment?.id) return;
    if (event.event === 'payment.captured' || event.event === 'order.paid') {
      const row = payment.order_id ? await this.repo.byOrderId(payment.order_id) : null;
      // Only orders we made, and only for the amount we asked.
      if (row && row.amount === payment.amount) await this.repo.markPaid(row.razorpayOrderId, payment.id, this.clock.now());
    } else if (event.event === 'refund.processed') {
      await this.repo.markRefunded(payment.id);
    }
  }

  private async ownerOrThrow(userId: string, eventId: string) {
    if (!(await this.repo.isOwner(userId, eventId))) throw new NotFoundException('Event not found');
  }
}
