import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'shared',
    environment: 'node',
    include: ['test/**/*.test.ts'],
    exclude: ['test/**/*.tz.test.ts', '**/node_modules/**'],
    env: { TZ: 'UTC' },
  },
});
