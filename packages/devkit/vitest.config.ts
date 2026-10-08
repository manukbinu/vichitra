import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { name: 'devkit', environment: 'node', include: ['test/**/*.test.ts'] },
});
