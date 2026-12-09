import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Set SELLSPACE_API_PROXY (for example http://127.0.0.1:3001, the address of
// `npm run dev:api`) to send /api requests from the dev server to the local
// API runner. Without it the dev server serves the frontend only.
const apiProxy = process.env.SELLSPACE_API_PROXY

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: apiProxy ? { proxy: { '/api': { target: apiProxy, changeOrigin: true } } } : undefined,
})
