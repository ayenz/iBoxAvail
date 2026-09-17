import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';

// BASE_PATH lets the app live under a sub-path (e.g. /stock/ behind a reverse proxy)
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  root: 'client',
  plugins: [vue(), tailwindcss()],
  build: { outDir: '../dist', emptyOutDir: true },
  server: {
    port: 5173,
    proxy: { '/api': { target: 'http://localhost:3000', changeOrigin: false } },
  },
});
