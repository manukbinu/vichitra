import { defineConfig } from 'vitest/config';

// One root config, many projects. Run with `npm test`.
export default defineConfig({
  test: {
    projects: [
      'packages/shared',
      'packages/devkit',
      'apps/web',
      'apps/admin',
      'infra',
      {
        // Re-run the shared suite in another time zone: IST logic must not depend on the machine TZ.
        test: {
          name: 'shared-tz-la',
          root: './packages/shared',
          environment: 'node',
          include: ['test/**/*.test.ts'],
          env: { TZ: 'America/Los_Angeles' },
        },
      },
    ],
  },
});
