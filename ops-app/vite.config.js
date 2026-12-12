import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Ops app: port 3001. API calls are proxied to the shared backend on 8000.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3001,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
