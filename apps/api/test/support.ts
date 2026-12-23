import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { MailSender } from '../src/auth/mail.sender.js';
import { RazorpayClient } from '../src/payments/razorpay.client.js';
import { configureApp } from '../src/configure-app.js';

/** Captures the sign-in codes the app "emails". */
export class FakeMail extends MailSender {
  readonly sent: { email: string; code: string }[] = [];
  async sendSignInCode(email: string, code: string) {
    this.sent.push({ email, code });
  }
}

/** The app on an in-memory database, with mail captured and the per-IP limit off. */
export async function createTestApp(overrides: { razorpay?: unknown } = {}) {
  // The platform team of the test app (A6).
  process.env.ADMIN_EMAILS = 'admin@example.com';
  const mail = new FakeMail();
  let builder = Test.createTestingModule({ imports: [AppModule] }).overrideProvider(MailSender).useValue(mail);
  if (overrides.razorpay) builder = builder.overrideProvider(RazorpayClient).useValue(overrides.razorpay);
  const moduleRef = await builder
    .overrideGuard(ThrottlerGuard)
    .useValue({ canActivate: () => true })
    .compile();
  const app = configureApp(moduleRef.createNestApplication({ rawBody: true })) as INestApplication<App>;
  await app.init();

  /** Signs in through the real routes; returns the session cookie to send with requests. */
  const signIn = async (email: string): Promise<string> => {
    await request(app.getHttpServer()).post('/api/auth/otp/request').send({ email }).expect(200);
    const code = mail.sent.filter((m) => m.email === email).at(-1)!.code;
    const res = await request(app.getHttpServer()).post('/api/auth/otp/verify').send({ email, code }).expect(200);
    const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
    return cookies.map((c) => c.split(';')[0]).find((c) => c.includes('sid='))!;
  };

  return { app, mail, signIn };
}
