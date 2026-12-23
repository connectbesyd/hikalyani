import type { INestApplication } from '@nestjs/common';
import { DrizzleOidcStateStore } from '../src/auth/drizzle-oidc-state.store.js';
import { createTestApp } from './support.js';

describe('Google sign-in state, kept in the database', () => {
  let app: INestApplication;
  let store: DrizzleOidcStateStore;

  beforeAll(async () => {
    app = (await createTestApp()).app;
    store = app.get(DrizzleOidcStateStore);
  });
  afterAll(() => app.close());

  const transaction = (state: string, expiresInMs: number) => ({
    state,
    provider: 'google',
    nonce: 'n1',
    codeVerifier: 'v1',
    redirectTo: '/',
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + expiresInMs),
  });

  it('gives a login back once, with its dates intact', async () => {
    const t = transaction('state-1', 60_000);
    await store.saveOidcState(t);
    const back = await store.consumeOidcState('state-1');
    expect(back).toMatchObject({ state: 'state-1', provider: 'google', nonce: 'n1', codeVerifier: 'v1' });
    expect(back!.expiresAt).toBeInstanceOf(Date);
    expect(back!.expiresAt.getTime()).toBe(t.expiresAt.getTime());
    // One use only: a replayed callback finds nothing.
    expect(await store.consumeOidcState('state-1')).toBeUndefined();
  });

  it('refuses an expired or unknown login', async () => {
    await store.saveOidcState(transaction('state-old', -1000));
    expect(await store.consumeOidcState('state-old')).toBeUndefined();
    expect(await store.consumeOidcState('never-started')).toBeUndefined();
  });
});
