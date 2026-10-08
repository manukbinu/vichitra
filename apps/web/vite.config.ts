import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
// Build tooling only (never bundled): the plugin serves .local-content in dev/preview.
// eslint-disable-next-line no-restricted-imports
import { vichitraLocal } from '@vichitra/devkit';

// Public site (vichitra). Dev + preview serve /content and /media from .local-content via devkit.
export default defineConfig({
  plugins: [react(), vichitraLocal({ role: 'web' })],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: { target: 'es2022', sourcemap: false, assetsInlineLimit: 2048 },
});
