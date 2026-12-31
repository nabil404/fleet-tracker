import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const API_PORT = process.env.API_PORT ?? '3000'

export default defineConfig({
  plugins: [
    // Must come before react().
    tanstackRouter({
      target: 'react',
      generatedRouteTree: './src/routes/routeTree.gen.ts',
      routeFileIgnorePattern: 'routeTree\\.gen',
      semicolons: true,
    }),
    react(),
    tailwindcss(),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { setupFiles: './src/i18n/index.ts' },
  // MapLibre starts its worker as a module.
  worker: { format: 'es' },
  server: {
    // The API only accepts realtime connections from the addresses in WEB_ORIGINS.
    port: 5173,
    strictPort: true,
    // The Cloudflare tunnel to this port.
    allowedHosts: ['tracker-web.nabil-shahid.xyz'],
    proxy: {
      '/realtime': { target: `ws://127.0.0.1:${API_PORT}`, ws: true },
      // Not /api: that would put the API docs, which have no login, on the tunnel.
      '/api/v1': { target: `http://127.0.0.1:${API_PORT}` },
    },
  },
})
