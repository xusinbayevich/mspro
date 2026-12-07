import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const API_PORT = process.env.API_PORT || '3101';

export default defineConfig({
  envPrefix: ['VITE_APP_'],
  plugins: [react(), tailwindcss()],
  optimizeDeps: { entries: ['index.html'] },
  server: {
    proxy: { '/api': { target: `http://127.0.0.1:${API_PORT}`, changeOrigin: false } },
  },
});
