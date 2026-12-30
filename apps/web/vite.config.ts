import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Proxy /api to the NestJS server during development so the browser talks to
// a single origin and CORS never gets in the way.
// The app is served at the domain root on the VPS (behind nginx/Traefik), so the
// base path is `/`. Override with VITE_BASE only if you host it under a subpath.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? process.env.VITE_BASE ?? '/' : '/',
  plugins: [react()],
  server: {
    port: 5173,
    // Bind to all interfaces so the dev server is reachable from other devices
    // on the network / through a tunnel (e.g. previewing on a phone, or via a
    // remote code-server forwarded URL) rather than only localhost.
    host: true,
    // Accept any Host header so whatever URL the remote code-server or tunnel
    // exposes (ngrok, Tailscale, a code-server proxy domain, a phone, ...) works
    // without maintaining an explicit allow-list. This is a dev-only server.
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
}));
