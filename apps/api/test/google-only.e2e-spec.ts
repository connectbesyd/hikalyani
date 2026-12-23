import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createTestApp } from './support.js';

describe('Sign-in with Google only (production)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    process.env.EMAIL_SIGN_IN = 'false';
    process.env.GOOGLE_CLIENT_ID = 'test.apps.googleusercontent.com';
    process.env.GOOGLE_CLIENT_SECRET = 'test-secret';
    app = (await createTestApp()).app;
  });
  afterAll(async () => {
    delete process.env.EMAIL_SIGN_IN;
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    await app.close();
  });

  it('offers Google and no email codes', async () => {
    expect((await request(app.getHttpServer()).get('/api/auth/providers').expect(200)).body).toEqual({ google: true, email: false });
    await request(app.getHttpServer()).post('/api/auth/otp/request').send({ email: 'a@example.com' }).expect(404);
    await request(app.getHttpServer()).post('/api/auth/otp/verify').send({ email: 'a@example.com', code: '123456' }).expect(404);
  });

});
