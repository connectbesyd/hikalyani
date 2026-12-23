import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { MailSender } from '../src/auth/mail.sender.js';
import { OTP_RULES } from '../src/auth/otp.service.js';
import { Clock } from '../src/common/clock.js';
import { configureApp } from '../src/configure-app.js';

/** Captures the codes the app "emails". */
class FakeMail extends MailSender {
  readonly sent: { email: string; code: string }[] = [];
  async sendSignInCode(email: string, code: string) {
    this.sent.push({ email, code });
  }
  lastCode() {
    return this.sent.at(-1)!.code;
  }
}

/** A clock the test moves by hand. */
class FakeClock extends Clock {
  current = new Date('2026-12-16T10:00:00Z');
  now() {
    return new Date(this.current);
  }
  advance(ms: number) {
    this.current = new Date(this.current.getTime() + ms);
  }
}

describe('A1: sign in with email and a verification code', () => {
  let app: INestApplication<App>;
  let mail: FakeMail;
  let clock: FakeClock;
  let counter = 0;

  /** A fresh address per test, so the per-email limits don't interfere. */
  const nextEmail = () => `guest${counter++}@example.com`;

  const http = () => request(app.getHttpServer());
  const requestCode = (email: string) => http().post('/api/auth/otp/request').send({ email });
  const verify = (email: string, code: string) => http().post('/api/auth/otp/verify').send({ email, code });
  const sessionCookie = (res: request.Response) => {
    const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
    return cookies.map((c) => c.split(';')[0]).find((c) => c.includes('sid='));
  };

  beforeAll(async () => {
    mail = new FakeMail();
    clock = new FakeClock();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailSender)
      .useValue(mail)
      .overrideProvider(Clock)
      .useValue(clock)
      // All requests here come from one IP; the per-IP limit has its own test (throttle.e2e-spec.ts).
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = configureApp(moduleRef.createNestApplication()) as INestApplication<App>;
    await app.init();
  });

  afterAll(() => app.close());

  it('signs up a new email, sets a session cookie, and /me returns the user', async () => {
    const email = nextEmail();
    const sent = await requestCode(email).expect(200);
    expect(sent.body).toMatchObject({ email, expiresInSeconds: 600, resendInSeconds: 30 });
    expect(sent.body.devCode).toBeUndefined(); // only with OTP_DEV_ECHO=true
    expect(mail.sent.at(-1)!.email).toBe(email);

    const res = await verify(email, mail.lastCode()).expect(200);
    expect(res.body.isNewUser).toBe(true);
    expect(res.body.user.email).toBe(email);
    const cookie = sessionCookie(res);
    expect(cookie).toBeDefined();

    const me = await http().get('/api/auth/me').set('Cookie', cookie!).expect(200);
    expect(me.body.user).toMatchObject({ id: res.body.user.id, email });
  });

  it('signs an existing email in to the same account, whatever its letter case', async () => {
    const email = nextEmail();
    await requestCode(email).expect(200);
    const first = await verify(email, mail.lastCode()).expect(200);

    clock.advance(OTP_RULES.resendCooldownMs);
    const shouted = `  ${email.toUpperCase()} `;
    await requestCode(shouted).expect(200);
    const second = await verify(shouted, mail.lastCode()).expect(200);

    expect(second.body.isNewUser).toBe(false);
    expect(second.body.user.id).toBe(first.body.user.id);
  });

  it('rejects a wrong code, and a code can be used only once', async () => {
    const email = nextEmail();
    await requestCode(email).expect(200);
    const code = mail.lastCode();
    const wrong = code === '000000' ? '111111' : '000000';

    await verify(email, wrong).expect(400);
    await verify(email, code).expect(200);
    await verify(email, code).expect(400);
  });

  it('a code only works for the email it was sent to', async () => {
    const a = nextEmail();
    const b = nextEmail();
    await requestCode(a).expect(200);
    await requestCode(b).expect(200);
    const codeForA = mail.sent.find((m) => m.email === a)!.code;
    const codeForB = mail.sent.find((m) => m.email === b)!.code;
    if (codeForA !== codeForB) await verify(b, codeForA).expect(400);
  });

  it('locks the code after 5 wrong attempts, even if the 6th is right', async () => {
    const email = nextEmail();
    await requestCode(email).expect(200);
    const code = mail.lastCode();
    const wrong = code === '000000' ? '111111' : '000000';

    for (let i = 0; i < OTP_RULES.maxAttempts; i++) await verify(email, wrong).expect(400);
    await verify(email, code).expect(400);
  });

  it('rejects an expired code', async () => {
    const email = nextEmail();
    await requestCode(email).expect(200);
    clock.advance(OTP_RULES.ttlMs + 1);
    await verify(email, mail.lastCode()).expect(400);
  });

  it('a new code replaces the previous one', async () => {
    const email = nextEmail();
    await requestCode(email).expect(200);
    const oldCode = mail.lastCode();
    clock.advance(OTP_RULES.resendCooldownMs);
    await requestCode(email).expect(200);
    const newCode = mail.lastCode();

    if (oldCode !== newCode) await verify(email, oldCode).expect(400);
    await verify(email, newCode).expect(200);
  });

  it('enforces the resend wait and the hourly limit per email', async () => {
    const email = nextEmail();
    await requestCode(email).expect(200);

    const tooSoon = await requestCode(email).expect(429);
    expect(tooSoon.body.retryAfterSeconds).toBe(30);

    for (let i = 1; i < OTP_RULES.maxSendsPerHour; i++) {
      clock.advance(OTP_RULES.resendCooldownMs);
      await requestCode(email).expect(200);
    }
    clock.advance(OTP_RULES.resendCooldownMs);
    await requestCode(email).expect(429);

    clock.advance(60 * 60_000);
    await requestCode(email).expect(200);
  });

  it('rejects invalid addresses and malformed bodies', async () => {
    const bad = await requestCode('anu@').expect(400);
    expect(bad.body.message).toBe('Enter a valid email address.');
    await requestCode('not an email').expect(400);
    await http().post('/api/auth/otp/request').send({}).expect(400);
    await http().post('/api/auth/otp/request').send({ phone: '9847012345' }).expect(400);
    await verify(nextEmail(), '12ab56').expect(400);
  });

  it('answers 401 without a session, and sign-out ends the session', async () => {
    await http().get('/api/auth/me').expect(401);

    const email = nextEmail();
    await requestCode(email).expect(200);
    const cookie = sessionCookie(await verify(email, mail.lastCode()).expect(200))!;

    await http().post('/api/auth/sign-out').set('Cookie', cookie).expect(204);
    await http().get('/api/auth/me').set('Cookie', cookie).expect(401);
  });

  it('keeps the session in the database', async () => {
    const email = nextEmail();
    await requestCode(email).expect(200);
    const res = await verify(email, mail.lastCode()).expect(200);
    const { DrizzleSessionStore } = await import('../src/auth/drizzle-session.store.js');
    const sessions = await app.get(DrizzleSessionStore).listUserSessions(res.body.user.id);
    expect(sessions).toHaveLength(1);
  });
});
