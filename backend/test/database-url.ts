// Banco exclusivo dos testes: é esvaziado antes de cada teste. O padrão usa o
// PostgreSQL do docker-compose.yml, em um banco separado do de desenvolvimento.
export const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ??
  'postgresql://saiko_user:saiko_password@localhost:5432/saiko_test'
