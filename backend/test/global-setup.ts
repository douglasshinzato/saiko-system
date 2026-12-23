import { execSync } from 'node:child_process'
import pg from 'pg'
import { testDatabaseUrl } from './database-url.js'

// Cria o banco de testes, se ainda não existir, e aplica as migrations
export default async function setup() {
  const url = new URL(testDatabaseUrl)
  const database = url.pathname.slice(1)

  // Os testes apagam todos os dados: recusa qualquer banco que não seja de teste
  if (!/^\w+_test$/.test(database)) {
    throw new Error(
      `O banco de testes precisa ter um nome terminado em "_test" (recebido: "${database}").`,
    )
  }

  url.pathname = '/postgres'
  const client = new pg.Client({ connectionString: url.href })
  try {
    await client.connect()
  } catch (cause) {
    throw new Error(
      'Não foi possível conectar ao PostgreSQL dos testes. Rode "docker compose up -d".',
      { cause },
    )
  }
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [
      database,
    ])
    if (!rowCount) await client.query(`CREATE DATABASE "${database}"`)
  } finally {
    await client.end()
  }

  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl },
    stdio: ['ignore', 'ignore', 'inherit'],
  })
}
