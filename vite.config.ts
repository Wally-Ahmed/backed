import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { netlifyFunctionsShim } from './dev/functions-shim.ts';
import { devEnvLogLine, loadDevEnv } from './scripts/load-dev-env.ts';

export default defineConfig(({ command, isPreview }) => {
  // Local dev server only (not `vite build`, not `vite preview`, not vitest):
  // put the git-ignored .env into process.env for the functions the shim
  // serves. Variables the real environment already has are left alone.
  if (command === 'serve' && !isPreview && !process.env.VITEST) {
    console.log(devEnvLogLine(loadDevEnv(fileURLToPath(new URL('.', import.meta.url)))));
  }
  return {
    plugins: [react(), netlifyFunctionsShim()],
    // Nothing from .env may reach the browser bundle. Vite itself never reads
    // the .env files (envDir: false), and client code could only see variables
    // with a prefix that none of ours use (not the default VITE_).
    envDir: false,
    envPrefix: 'BACKED_PUBLIC_',
    server: {
      port: Number(process.env.PORT) || 5273,
      strictPort: true,
    },
    test: {
      environment: 'node',
      include: ['tests/**/*.test.ts'],
    },
  };
});
