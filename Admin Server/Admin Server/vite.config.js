import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { loginApiPlugin } = require('./electron/dev-api.cjs')

// Injected only into production builds; the Vite dev server needs inline scripts for hot reload.
const contentSecurityPolicy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'"
const productionCsp = {
  name: 'production-csp',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy }, injectTo: 'head-prepend' }],
}
export default defineConfig({ base: './', plugins: [react(), loginApiPlugin(), productionCsp], server: { host: '127.0.0.1', port: 5175,
    strictPort: true,} })