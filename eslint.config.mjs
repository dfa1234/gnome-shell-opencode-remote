import eslint from '@eslint/js';
import {defineConfig, globalIgnores} from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(globalIgnores(['.nx/**', 'coverage/**', 'dist/**']), {
  files: ['**/*.ts'],
  extends: [eslint.configs.recommended, tseslint.configs.recommended, tseslint.configs.stylistic],
  rules: {eqeqeq: ['error', 'always', {null: 'ignore'}]},
});
