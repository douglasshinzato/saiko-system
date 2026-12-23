import { defineConfig } from 'vitest/config'
import { testDatabaseUrl } from './test/database-url.js'

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    globalSetup: ['test/global-setup.ts'],
    setupFiles: ['test/setup.ts'],
    env: { DATABASE_URL: testDatabaseUrl, JWT_SECRET: 'segredo-dos-testes' },
    // Todos os arquivos usam o mesmo banco
    fileParallelism: false,
  },
})
