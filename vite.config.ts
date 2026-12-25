import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// One id per build. The service worker is registered as sw.js?v=<id>, so each
// deploy installs a new worker with a new cache name and the old cache is
// dropped on activation.
const buildId = Date.now().toString(36)

export default defineConfig({
  base: './',
  plugins: [react()],
  define: { __BUILD_ID__: JSON.stringify(buildId) },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
})
