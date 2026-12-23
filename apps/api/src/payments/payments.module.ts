import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { Clock } from '../common/clock.js';
import { EventPaymentController, PaymentWebhookController } from './payments.controller.js';
import { PaymentsRepository } from './payments.repository.js';
import { PaymentsService } from './payments.service.js';
import { HttpRazorpayClient, RazorpayClient } from './razorpay.client.js';

@Module({
  controllers: [EventPaymentController, PaymentWebhookController],
  providers: [
    PaymentsService,
    PaymentsRepository,
    Clock,
    { provide: RazorpayClient, inject: [APP_CONFIG], useFactory: (config: AppConfig) => new HttpRazorpayClient(config.razorpay) },
  ],
  exports: [PaymentsService],
})
export class PaymentsModule {}
