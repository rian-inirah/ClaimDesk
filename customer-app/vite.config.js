import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Customer app: port 3000. API calls are proxied to the shared backend on 8000.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 3000,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
