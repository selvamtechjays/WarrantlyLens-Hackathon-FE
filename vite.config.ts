import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Dev: Vite on :5173 proxies the API + voice/dashboard WebSockets to FastAPI on :8000.
// Prod: `npm run build` -> dist/, served by FastAPI at "/" (one deployable unit).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://127.0.0.1:8000', ws: true, changeOrigin: true },
      '/health': 'http://127.0.0.1:8000',
    },
  },
  build: {
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (/[\/]node_modules[\/](three|@react-three|postprocessing)/.test(id)) return 'three'
          if (id.includes('framer-motion') || id.includes('motion-dom')) return 'motion'
        },
      },
    },
  },
})
