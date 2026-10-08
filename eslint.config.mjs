import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      'infra/cdk.out/**',
      '.local-content/**',
      '.e2e-content/**',
      'backups/**',
      'playwright-report/**',
      'test-results/**',
      'apps/web/public/**',
      'apps/admin/public/**',
      'infra/functions/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    files: ['apps/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      'jsx-a11y': jsxA11y,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: 'Never render admin-supplied content as HTML.',
        },
      ],
    },
  },
  {
    // The public site must never ship AWS SDKs, Amplify or dev-only tooling.
    files: ['apps/web/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@aws-sdk/*', 'aws-amplify', 'aws-amplify/*'],
              message: 'apps/web is static: no AWS SDK.',
            },
            { group: ['@vichitra/devkit', '@vichitra/devkit/*'], message: 'devkit is dev-only.' },
          ],
        },
      ],
    },
  },
  {
    // Shared core stays framework-free so it runs in browsers, Node scripts and CDK.
    files: ['packages/shared/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react-dom', '@aws-sdk/*', 'aws-amplify'],
              message: 'shared must stay pure TS.',
            },
          ],
        },
      ],
    },
  },
  prettier,
);
