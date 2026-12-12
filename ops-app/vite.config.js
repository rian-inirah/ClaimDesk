import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Ops app: port 3001. API calls are proxied to the shared backend on 8000.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 3001,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
})
