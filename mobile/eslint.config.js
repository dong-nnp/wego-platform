// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const eslintConfigPrettier = require('eslint-config-prettier');

module.exports = defineConfig([
  expoConfig,
  {
    rules: {
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'no-debugger': 'error',
      eqeqeq: ['error', 'smart'],
    },
  },
  // Phải đứng cuối: tắt các rule format xung đột với Prettier.
  eslintConfigPrettier,
  {
    ignores: ['dist/**', '.expo/**', 'expo-env.d.ts'],
  },
]);
