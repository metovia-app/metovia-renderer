import { defineConfig, globalIgnores } from 'eslint/config';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default defineConfig([
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['examples/**/*.js'],
    languageOptions: { globals: { window: 'readonly', document: 'readonly' } },
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        console: 'readonly',
        process: 'readonly',
        URL: 'readonly',
        Buffer: 'readonly',
        window: 'readonly',
        getComputedStyle: 'readonly',
        innerWidth: 'readonly',
        sessionStorage: 'readonly',
        crypto: 'readonly',
        document: 'readonly',
        Response: 'readonly',
        setTimeout: 'readonly',
      },
    },
  },
  globalIgnores(['**/dist/**', '.audit/**']),
]);
