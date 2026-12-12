import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Customer app: port 3000. API calls are proxied to the shared backend on 8000.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
