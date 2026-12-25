import { defineConfig } from 'vitest/config';

// A separate config from vite.config.ts: engine and storage tests run in plain Node, so no app plugins.
export default defineConfig({
  test: {
    environment: 'node',
    // The scripts have their tests beside them, outside src/.
    include: ['src/**/*.test.ts', 'scripts/*.test.mjs', 'scripts/knowledge-index/*.test.mjs', 'scripts/backlog/*.test.mjs', 'scripts/squash/*.test.mjs', 'scripts/readme/*.test.mjs', 'scripts/structure/*.test.mjs'],
    setupFiles: ['./src/test/setup.ts'],
    // The storage tests boot the whole app several times over fake IndexedDB; 5 s is too tight when the machine is shared.
    testTimeout: 30_000,
    // Their beforeEach boots the whole app (migrations) and needs more than the default 10 s under load.
    hookTimeout: 120_000,
  },
});
