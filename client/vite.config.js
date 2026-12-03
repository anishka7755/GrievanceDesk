import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_TARGET = 'http://localhost:3000';

export default defineConfig({
  root: __dirname,
  plugins: [react()],
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true
  },
  server: {
    port: 5173,
    proxy: {
      '/health': API_TARGET,
      '/auth': API_TARGET,
      '/me': API_TARGET,
      '/meta': API_TARGET,
      '/grievances': API_TARGET,
      '/attachments': API_TARGET,
      '/internal-attachments': API_TARGET,
      '/notifications': API_TARGET,
      '/dashboard': API_TARGET,
      '/admin': API_TARGET
    }
  }
});
