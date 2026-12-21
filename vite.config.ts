/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

// The bundle leaves `react` and `react/jsx-runtime` out: the app provides them from `globalThis.DungeonManagerHost`.
export default defineConfig({
  build: {
    lib: {
      entry: 'src/index.ts',
      formats: ['iife'] as const,
      // The app runs the bundle and reads `DungeonManagerExtension.default`.
      name: 'DungeonManagerExtension',
      fileName: () => 'extension.js',
    },
    rollupOptions: {
      external: ['react', 'react/jsx-runtime', '@dungeon-manager/host'],
      output: {
        exports: 'named' as const,
        globals: {
          react: 'DungeonManagerHost.react',
          'react/jsx-runtime': 'DungeonManagerHost.jsxRuntime',
          '@dungeon-manager/host': 'DungeonManagerHost',
        },
      },
    },
    cssCodeSplit: false,
    minify: false,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
