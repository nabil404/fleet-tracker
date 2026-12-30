import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // MapLibre starts its worker as a module.
  worker: { format: 'es' },
  server: {
    // The API only accepts realtime connections from the addresses in WEB_ORIGINS.
    port: 5173,
    strictPort: true,
    // The Cloudflare tunnel to this port.
    allowedHosts: ['tracker-web.nabil-shahid.xyz'],
    proxy: { '/realtime': { target: 'ws://127.0.0.1:3000', ws: true } },
  },
})
