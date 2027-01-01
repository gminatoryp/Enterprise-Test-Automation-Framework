import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import playwright from 'eslint-plugin-playwright';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules/', 'reports/', 'docs/'] },
  js.configs.recommended,

  // Type-aware rules. The important one is no-floating-promises: it catches a
  // missing `await`, the most common cause of flaky Playwright tests.
  {
    files: ['**/*.ts'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: { parserOptions: { projectService: true } },
  },

  // Playwright rules: no hard waits, no focused tests, no conditional assertions.
  {
    files: ['tests/**/*.ts'],
    extends: [playwright.configs['flat/recommended']],
    rules: {
      'playwright/no-wait-for-timeout': 'error',
      'playwright/no-focused-test': 'error',
      'playwright/no-skipped-test': 'error',
      // expectBody() asserts status, headers and schema, so it counts as an assertion.
      'playwright/expect-expect': ['error', { assertFunctionNames: ['expectBody', 'expectError'] }],
    },
  },

  // Playwright reads a fixture's dependencies from its first parameter, so a fixture
  // with no dependencies has to be written as `async ({}, use)`.
  { files: ['fixtures/**/*.ts'], rules: { 'no-empty-pattern': 'off' } },

  { files: ['app/public/**/*.js'], languageOptions: { globals: globals.browser } },
  prettier,
);
