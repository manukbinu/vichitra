import { defineConfig } from 'vitest/config';

// CDK synthesis is slow on a cold start (esp. Windows): generous test + hook timeouts.
export default defineConfig({
  test: {
    name: 'infra',
    environment: 'node',
    include: ['test/**/*.test.ts'],
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
