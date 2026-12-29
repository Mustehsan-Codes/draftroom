import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['.next/', 'next-env.d.ts', 'playwright-report/', 'test-results/']),
  tseslint.configs.strict,
  reactHooks.configs.flat.recommended,
  { rules: { '@typescript-eslint/no-non-null-assertion': 'off' } },
);
