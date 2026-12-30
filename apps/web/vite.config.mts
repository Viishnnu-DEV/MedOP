import { defineConfig, loadEnv } from 'vite';
export default defineConfig(({ mode }) => {
  const api = (
    process.env.VITE_API_URL ||
    loadEnv(mode, '../..', 'VITE_').VITE_API_URL ||
    'http://127.0.0.1:4000'
  ).replace('://localhost:', '://127.0.0.1:');
  return {
    define: {
      __DESIGN__: mode === 'development',
      __REGRESSION__: mode === 'development' && !!process.env.E2E_SCHEMA,
    },
    esbuild: { jsx: 'automatic' },
    server: {
      host: 'localhost',
      port: Number(process.env.WEB_PORT ?? 5173),
      strictPort: true,
      proxy: { '/api': api, '/socket.io': { target: api, ws: true } },
    },
  };
});
