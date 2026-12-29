import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8005',
        changeOrigin: false, // Host asli diteruskan agar login dari HP dikenali (corsPolicy.js)
        proxyTimeout: 300000, // 5 minutes
        timeout: 300000,      // 5 minutes
      },
      '/uploads': {
        target: 'http://127.0.0.1:8005',
        changeOrigin: true,
      }
    }
  }
})
