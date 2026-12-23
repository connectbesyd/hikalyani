import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { events, payments, type PaymentRow } from '../db/schema.js';

@Injectable()
export class PaymentsRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** Only the owner pays for an event. */
  async isOwner(userId: string, eventId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.id, eventId), eq(events.ownerId, userId)));
    return rows.length > 0;
  }

  async hasPaid(eventId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: payments.id })
      .from(payments)
      .where(and(eq(payments.eventId, eventId), eq(payments.kind, 'event'), eq(payments.status, 'paid')))
      .limit(1);
    return rows.length > 0;
  }

  /** The newest order of this event that is still waiting for payment. */
  async openOrder(userId: string, eventId: string, amount: number): Promise<PaymentRow | null> {
    const [row] = await this.db
      .select()
      .from(payments)
      .where(
        and(eq(payments.eventId, eventId), eq(payments.userId, userId), eq(payments.kind, 'event'), eq(payments.status, 'created'), eq(payments.amount, amount)),
      )
      .orderBy(desc(payments.createdAt))
      .limit(1);
    return row ?? null;
  }

  async create(row: { kind: string; userId: string; eventId: string; amount: number; currency: string; razorpayOrderId: string }): Promise<PaymentRow> {
    const [created] = await this.db.insert(payments).values(row).returning();
    return created;
  }

  async byOrderId(orderId: string): Promise<PaymentRow | null> {
    const [row] = await this.db.select().from(payments).where(eq(payments.razorpayOrderId, orderId));
    return row ?? null;
  }

  /** Marks the order paid. Safe to repeat: the browser and the webhook both call it. */
  async markPaid(orderId: string, paymentId: string, at: Date): Promise<void> {
    await this.db
      .update(payments)
      .set({ status: 'paid', razorpayPaymentId: paymentId, paidAt: at })
      .where(and(eq(payments.razorpayOrderId, orderId), eq(payments.status, 'created')));
  }

  async markRefunded(paymentId: string): Promise<void> {
    await this.db.update(payments).set({ status: 'refunded' }).where(eq(payments.razorpayPaymentId, paymentId));
  }
}
