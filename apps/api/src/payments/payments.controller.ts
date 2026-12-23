import { Body, Controller, Get, Headers, HttpCode, Param, Post, Req, type RawBodyRequest } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import type { Request } from 'express';
import { z } from 'zod';
import type { User } from '../users/users.repository.js';
import { eventId } from '../events/events.schemas.js';
import { PaymentsService } from './payments.service.js';

const verifySchema = z.object({
  razorpay_order_id: z.string().min(1).max(100),
  razorpay_payment_id: z.string().min(1).max(100),
  razorpay_signature: z.string().min(1).max(200),
});

/** Paying for an invitation: the owner's side. */
@Controller('events/:id/payment')
export class EventPaymentController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  state(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return this.payments.stateFor(user.id, id);
  }

  @Post('order')
  @HttpCode(200)
  order(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return this.payments.createOrder(user.id, id);
  }

  @Post('verify')
  @HttpCode(200)
  verify(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string, @Body({ schema: verifySchema }) body: z.infer<typeof verifySchema>) {
    return this.payments.verify(user.id, id, {
      orderId: body.razorpay_order_id,
      paymentId: body.razorpay_payment_id,
      signature: body.razorpay_signature,
    });
  }
}

/** Razorpay's own calls. Public, but every body is checked against the webhook secret. */
@Controller('payments')
export class PaymentWebhookController {
  constructor(private readonly payments: PaymentsService) {}

  @Public()
  @Post('webhook')
  @HttpCode(200)
  async webhook(@Req() req: RawBodyRequest<Request>, @Headers('x-razorpay-signature') signature: string | undefined) {
    await this.payments.webhook(req.rawBody, signature);
    return { received: true };
  }
}
