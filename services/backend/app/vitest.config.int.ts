import { defineConfig } from 'vitest/config';
import './src/load-env.js';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    include: ['test/**/*.int-spec.ts'],
    globalSetup: ['test/utils/global-setup.ts'],
    // These tests share one database.
    fileParallelism: false,
  },
});
