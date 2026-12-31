import {defineConfig} from 'vitest/config';

export default defineConfig({
  test: {
    include: ['projects/**/*.spec.ts'],
    coverage: {
      // The other modules need GJS: `test/check.spec.ts` runs them outside of Node.
      include: ['projects/extension/src/**/*.ts'],
      reporter: ['text', 'html'],
    },
  },
});
