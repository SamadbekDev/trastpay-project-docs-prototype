import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // Non-VITE_ variables stay on the dev server and are never bundled into the browser code.
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
  const backend = env.DOCS_BACKEND_URL || 'http://localhost:4000';
  const apiKey = env.DOCS_API_KEY || '';

  return {
    plugins: [react()],
    server: {
      port: 5173,
      open: false,
      proxy: {
        '/api': {
          target: backend,
          changeOrigin: true,
          // Inject the backend write key server-side so it is not exposed to the browser bundle.
          headers: apiKey ? { 'X-API-Key': apiKey } : undefined,
        },
      },
    },
  };
});
