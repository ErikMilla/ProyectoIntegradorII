import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Backend al que el proxy reenvia /api y /uploads.
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:8081'

// Para el navegador, /api esta en el mismo dominio que la pagina, asi que no
// hay CORS. Pero el navegador igual envia "Origin" (por ejemplo el dominio del
// tunel) y Spring lo rechazaria por no ser http://localhost:5173. Se quita ese
// encabezado antes de reenviar la peticion al backend.
const destinoBackend = {
  target: BACKEND_URL,
  configure: (proxy) => {
    proxy.on('proxyReq', (proxyReq) => proxyReq.removeHeader('origin'))
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Permite abrir el servidor de desarrollo desde un tunel de Cloudflare.
    allowedHosts: ['.trycloudflare.com'],
    // Con VITE_API_URL vacio, el navegador llama a /api y /uploads en el mismo
    // dominio y Vite los reenvia al backend local (sin CORS y con cookies/CSRF).
    proxy: {
      '/api': destinoBackend,
      '/uploads': destinoBackend,
    },
  },
})
