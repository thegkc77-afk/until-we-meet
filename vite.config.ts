import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { port: 5173, host: '0.0.0.0' },
  build: { target: 'es2019', assetsInlineLimit: 0, assetsDir: '', chunkSizeWarningLimit: 2000 }
});
