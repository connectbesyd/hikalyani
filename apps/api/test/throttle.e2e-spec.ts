import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { MailSender } from '../src/auth/mail.sender.js';
import { configureApp } from '../src/configure-app.js';

describe('A1 / N2: per-IP rate limit on sending codes', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailSender)
      .useValue({ sendSignInCode: async () => {} })
      .compile();
    app = configureApp(moduleRef.createNestApplication()) as INestApplication<App>;
    await app.init();
  });

  afterAll(() => app.close());

  it('answers 429 after 10 code requests a minute from one IP, across different emails', async () => {
    for (let i = 0; i < 10; i++) {
      await request(app.getHttpServer())
        .post('/api/auth/otp/request')
        .send({ email: `throttle${i}@example.com` })
        .expect(200);
    }
    await request(app.getHttpServer())
      .post('/api/auth/otp/request')
      .send({ email: 'throttle-last@example.com' })
      .expect(429);
  });
});
