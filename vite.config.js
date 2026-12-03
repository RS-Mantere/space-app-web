import { defineConfig } from 'vite';

// CelesTrak is proxied so the browser can fetch live satellite elements
// without depending on CORS headers. The app falls back to a direct fetch
// (and then to a synthetic satellite population) when no proxy exists.
const proxy = {
  '/celestrak': {
    target: 'https://celestrak.org',
    changeOrigin: true,
    rewrite: (p) => p.replace(/^\/celestrak/, ''),
  },
};

export default defineConfig({
  server: { port: 5173, proxy },
  preview: { port: 4173, proxy },
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      // three.js changes rarely: its own long-cached chunk; app code and on-demand features split off
      output: { manualChunks: (id) => (id.includes('node_modules/three') ? 'three' : undefined) },
    },
  },
});
