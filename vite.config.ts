import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { netlifyFunctionsShim } from './dev/functions-shim.ts';

export default defineConfig({
  plugins: [react(), netlifyFunctionsShim()],
  server: {
    port: Number(process.env.PORT) || 5273,
    strictPort: true,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
