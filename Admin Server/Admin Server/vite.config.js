import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { loginApiPlugin } = require('./electron/dev-api.cjs')

export default defineConfig({ base: './', plugins: [react(), loginApiPlugin()], server: { host: '127.0.0.1', port: 5175,
    strictPort: true,} })