import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    restoreMocks: true,
    unstubGlobals: true,
    setupFiles: ['tests/support/setup.ts'],
    env: {
      VITE_SUPABASE_URL: 'https://fake.supabase.test',
      VITE_SUPABASE_ANON_KEY: 'synthetic-anon-key',
    },
  },
});
