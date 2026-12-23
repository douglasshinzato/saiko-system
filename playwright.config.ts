import { defineConfig } from '@playwright/test'

// Testes das telas com a API e o banco de verdade. Usa portas e banco próprios, para não
// encontrar os de desenvolvimento. O banco não é esvaziado: cada teste cria os seus dados.
const API_URL = 'http://localhost:3100'
const APP_URL = 'https://localhost:4300'
const DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? 'postgresql://saiko_user:saiko_password@localhost:5432/saiko_e2e'

// Os testes criam contas e pedidos: recusa qualquer banco que não seja o deles
if (!/^\/\w+_e2e$/.test(new URL(DATABASE_URL).pathname)) {
  throw new Error('O banco dos testes precisa ter um nome terminado em "_e2e".')
}

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  timeout: 60_000,
  use: {
    baseURL: APP_URL,
    ignoreHTTPSErrors: true, // certificado local do Vite
    locale: 'pt-BR',
    actionTimeout: 10_000,
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'npm run build && npm run db:migrate && npm run db:seed && npm start',
      cwd: 'backend',
      url: `${API_URL}/health`,
      timeout: 120_000,
      env: {
        DATABASE_URL,
        JWT_SECRET: 'segredo-dos-testes',
        FRONTEND_URL: APP_URL,
        PORT: '3100',
      },
    },
    {
      command: 'npm run build && npm run preview -- --port 4300 --strictPort',
      cwd: 'frontend',
      url: APP_URL,
      ignoreHTTPSErrors: true,
      timeout: 120_000,
      env: { VITE_API_URL: API_URL },
    },
  ],
})
