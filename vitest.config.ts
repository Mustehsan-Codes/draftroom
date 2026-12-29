import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': new URL('./src', import.meta.url).pathname.replace(/^\/(\w:)/, '$1') } },
  test: {
    include: ['tests/**/*.test.ts'],
    env: { BETTER_AUTH_SECRET: 'only-used-by-the-tests-0123456789abcdef', BETTER_AUTH_URL: 'http://localhost:3000' },
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
