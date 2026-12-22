import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Injected only into production builds; the Vite dev server needs inline scripts for hot reload.
const contentSecurityPolicy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'"
const productionCsp = {
  name: 'production-csp',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy }, injectTo: 'head-prepend' }],
}
export default defineConfig({
  base: './',
  plugins: [react(), productionCsp],
  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
  },
})
