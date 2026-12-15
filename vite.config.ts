/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// GitHub Pages serves the app from /<repo-name>/. CI sets VITE_BASE; locally it is '/'.
const base = process.env.VITE_BASE ?? '/';
const version = (process.env.GITHUB_SHA ?? 'dev').slice(0, 7);

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    target: 'es2022',
    sourcemap: true,
  },
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    environment: 'node',
    // UI tests opt in per file with: // @vitest-environment jsdom
    benchmark: { include: ['src/**/*.bench.ts'] },
  },
});
