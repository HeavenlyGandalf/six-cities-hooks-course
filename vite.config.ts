import babel from '@rolldown/plugin-babel';
import react, {reactCompilerPreset} from '@vitejs/plugin-react';
import {defineConfig} from 'vitest/config';

// https://vite.dev/config/
// https://vitest.dev/config/
export default defineConfig({
  plugins: [react(), babel({presets: [reactCompilerPreset()]})],
  test: {
    maxWorkers: process.env.CI ? 2 : undefined,
    env: {
      VITE_API_URL: '',
      VITE_YANDEX_MAPS_KEY: '',
      VITE_API_JITTER: 'false',
    },
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/setup-tests.ts'],
    coverage: {
      include: ['src/hooks/**/*.{ts,tsx}'],
      thresholds: {
        lines: 90,
        branches: 90,
      },
    },
    // По умолчанию Vitest подменяет любой CSS пустой строкой. Текст нужен только импортам с ?raw.
    css: {
      include: [/\.css\?raw$/],
    },
  },
});
