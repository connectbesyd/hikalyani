import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

const base = { DATABASE_URL: 'postgres://x', OTP_SECRET: 'x'.repeat(32) };
const production = {
  ...base,
  NODE_ENV: 'production',
  STORAGE_DRIVER: 's3',
  S3_BUCKET: 'photos',
  S3_ENDPOINT: 'https://acc.r2.cloudflarestorage.com',
  S3_ACCESS_KEY_ID: 'id',
  S3_SECRET_ACCESS_KEY: 'secret',
  GOOGLE_CLIENT_ID: 'id.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'secret',
};
const withEmail = { ...production, EMAIL_SIGN_IN: 'true', RESEND_API_KEY: 're_123', MAIL_FROM: 'Hello Kalyani <login@example.com>' };

describe('loadConfig', () => {
  it('runs in development with a folder for photos, email codes on, and the log for mail', () => {
    const c = loadConfig(base);
    expect(c.emailSignIn).toBe(true);
    expect(c.storage).toEqual({ driver: 'local', root: './.data/uploads' });
    expect(c.mail).toBeNull();
    expect(c.trustProxy).toBe(0);
  });

  it('signs in with Google only in production, so no email service is needed', () => {
    const c = loadConfig(production);
    expect(c.emailSignIn).toBe(false);
    expect(c.mail).toBeNull();
    expect(c.google).toEqual({ clientId: 'id.apps.googleusercontent.com', clientSecret: 'secret' });
    // Hosting comes first: without Google keys yet the site still starts (sign-in waits for the keys).
    expect(loadConfig({ ...production, GOOGLE_CLIENT_ID: undefined }).google).toBeNull();
    expect(() => loadConfig({ ...production, OTP_SECRET: undefined })).not.toThrow(); // codes are off
  });

  it('takes R2/S3 photo storage, real email and two proxies in production', () => {
    const c = loadConfig(withEmail);
    expect(c.storage).toEqual({
      driver: 's3',
      bucket: 'photos',
      endpoint: 'https://acc.r2.cloudflarestorage.com',
      region: 'auto',
      accessKeyId: 'id',
      secretAccessKey: 'secret',
    });
    expect(c.mail).toEqual({ resendApiKey: 're_123', from: 'Hello Kalyani <login@example.com>' });
    expect(c.trustProxy).toBe(2);
    expect(loadConfig({ ...withEmail, TRUST_PROXY: '1' }).trustProxy).toBe(1);
  });

  it('refuses to start in production without a place for photos, email, or a proper secret', () => {
    expect(() => loadConfig({ ...production, STORAGE_DRIVER: undefined })).toThrow(/STORAGE_DRIVER/);
    expect(() => loadConfig({ ...production, S3_BUCKET: undefined })).toThrow(/S3_BUCKET/);
    expect(() => loadConfig({ ...withEmail, RESEND_API_KEY: undefined })).toThrow(/RESEND_API_KEY/);
    expect(() => loadConfig({ ...withEmail, MAIL_FROM: undefined })).toThrow(/MAIL_FROM/);
    expect(() => loadConfig({ ...withEmail, OTP_SECRET: 'short' })).toThrow(/OTP_SECRET/);
    expect(() => loadConfig({ ...production, TRUST_PROXY: 'lots' })).toThrow(/TRUST_PROXY/);
  });

  it('never echoes sign-in codes in production', () => {
    expect(loadConfig({ ...withEmail, OTP_DEV_ECHO: 'true' }).otpDevEcho).toBe(false);
  });
});
