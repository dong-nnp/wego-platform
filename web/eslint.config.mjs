import { defineConfig, globalIgnores } from 'eslint/config';
import eslintConfigPrettier from 'eslint-config-prettier';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

import { sharedRules } from '../eslint.config.base.mjs';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  sharedRules,
  // Phải đứng cuối: tắt các rule format xung đột với Prettier.
  eslintConfigPrettier,
  globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts']),
]);

export default eslintConfig;
