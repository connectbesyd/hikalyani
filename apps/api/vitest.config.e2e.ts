import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Each test file gets its own in-memory Postgres (PGlite) with migrations applied.
    env: { DATABASE_URL: 'pglite://memory', OTP_DEV_ECHO: 'false', STORAGE_DRIVER: 'memory' },
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
});
