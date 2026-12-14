/// <reference types="vitest" />
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  cacheDir: '../../node_modules/.vite/apps/site',

  resolve: {
    tsconfigPaths: true,
    alias: {
      '@/site': dirname,
    },
  },

  test: {
    root: dirname,
    watch: false,
    environment: 'jsdom',
    include: ['app/**/*.spec.tsx', 'src/**/*.spec.ts'],
    reporters: ['default'],
  },
});
