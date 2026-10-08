import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { vichitraLocal } from '@vichitra/devkit';

// Admin portal. In dev, devkit serves /config.json (mode "local") and the /__local write API.
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    vichitraLocal({ role: 'admin', siteUrl: 'http://localhost:5173' }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5174, strictPort: true },
  preview: { port: 4174, strictPort: true },
  worker: { format: 'es' },
  build: { target: 'es2022', sourcemap: false },
});
