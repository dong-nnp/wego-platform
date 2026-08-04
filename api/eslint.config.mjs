// @ts-check
import globals from 'globals';
import tseslint from 'typescript-eslint';

import base, { sharedIgnores } from '../eslint.config.base.mjs';

export default tseslint.config(
  sharedIgnores,
  { ignores: ['dist/**', 'prisma/**'] },
  ...base,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      sourceType: 'module',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      // Nest dùng class rỗng gắn decorator làm marker cho module — không phải code thừa.
      '@typescript-eslint/no-extraneous-class': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
    },
  },
);
