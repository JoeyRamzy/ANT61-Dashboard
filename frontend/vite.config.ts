
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// =========================================
// VITE AND VITEST CONFIGURATION
// Configures the React development environment
// and Vitest's jsdom testing environment.
// =========================================

export default defineConfig({
  plugins: [react()],

  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    css: true,
    clearMocks: true,

    include: [
      'src/test/**/*Test.{ts,tsx}',
      'src/test/**/*.{test,spec}.{ts,tsx}',
    ],
  },
});
