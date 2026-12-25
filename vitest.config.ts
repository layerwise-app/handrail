import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      // Tests run the real server code on SQLite in memory.
      { find: 'cloudflare:workers', replacement: at('./tests/worker.ts') },
      { find: /^~\//, replacement: at('./src/') }
    ]
  },
  test: { setupFiles: ['./tests/setup.ts'], include: ['tests/**/*.test.ts'], testTimeout: 20_000 }
});
