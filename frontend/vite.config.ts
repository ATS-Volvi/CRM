import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    plugins: [react()],
    define: {
      'process.env.VITE_API_BASE_URL': JSON.stringify(process.env.VITE_API_BASE_URL ?? env.VITE_API_BASE_URL ?? ''),
      'process.env.VITE_APP_MODE': JSON.stringify(process.env.VITE_APP_MODE ?? env.VITE_APP_MODE ?? ''),
    },
    server: {
      host: true,
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:5506',
          changeOrigin: true,
          secure: false,
          xfwd: true,
        }
      }
    }
  }
})
