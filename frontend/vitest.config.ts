import path from 'path'
import { defineConfig } from 'vitest/config'

// Separado do vite.config.ts: os testes não precisam do PWA nem do HTTPS local
export default defineConfig({
  test: {
    include: ['test/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    setupFiles: ['test/setup.ts'],
    env: { VITE_API_URL: 'http://api.test' },
    unstubGlobals: true,
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
})
