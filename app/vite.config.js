import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' keeps the build working from a GitHub Pages project URL,
// from a USB stick served by python, or from localhost. No server needed.
export default defineConfig({
  base: './',
  plugins: [react()],
  // loopback only: nothing here should ever be reachable from another device
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
  build: { target: 'es2019', assetsInlineLimit: 0, outDir: '../docs', emptyOutDir: true }
})
