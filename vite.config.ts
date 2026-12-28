import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Static site build for Cloudflare Pages Free (no server, relative base path).
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2500,
    assetsInlineLimit: 0,
    // Let Rollup choose chunk boundaries. Hand-written groups that separate @react-three/rapier
    // from @react-three/fiber create a circular chunk that breaks at runtime.
  },
  server: { host: '0.0.0.0', port: 5173 },
  preview: { host: '0.0.0.0', port: 4173 },
});
