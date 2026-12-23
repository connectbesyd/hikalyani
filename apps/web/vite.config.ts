/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { shareMetaPlugin } from './server/vite-share-plugin.ts'

export default defineConfig({
  // The API the dev server asks for an invitation's link-preview tags.
  plugins: [react(), shareMetaPlugin(process.env.API_ORIGIN ?? 'http://localhost:3000')],
  // Tests keep their own cache: sharing node_modules/.vite with the dev server made Vitest load a second copy
  // of itself on some runs, so test files could not find their suite or the jest-dom matchers.
  cacheDir: process.env.VITEST ? 'node_modules/.vite-test' : 'node_modules/.vite',
  server: {
    // The browser talks to one origin; Vite forwards /api to the NestJS API.
    proxy: { '/api': 'http://localhost:3000' },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
    // The guest page is large; full renders in jsdom take a few seconds under load.
    testTimeout: 15_000,
    // Vitest's on-disk module cache kept stale copies: on some runs the test files got a second copy of vitest
    // ("failed to find the current suite") and lost the jest-dom matchers. A few seconds slower, but steady.
    fsModuleCache: false,
  },
})
