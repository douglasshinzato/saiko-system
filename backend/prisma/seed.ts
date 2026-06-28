import fs from 'node:fs'
import path from 'node:path'

if (fs.existsSync(path.join(process.cwd(), '.env'))) {
  process.loadEnvFile()
}

import bcrypt from 'bcryptjs'
import pkg from '@prisma/client'
const { PrismaClient } = pkg
import { PrismaNeon } from '@prisma/adapter-neon'

const adapter = new PrismaNeon({ connectionString: process.env.DATABASE_URL! })
const prisma = new PrismaClient({ adapter })

async function main() {
  const username = 'admin'
  const existing = await prisma.user.findUnique({ where: { username } })

  if (existing) {
    console.log('Usuário admin já existe. Seed ignorado.')
    return
  }

  const passwordHash = await bcrypt.hash('admin123', 12)

  const user = await prisma.user.create({
    data: {
      name: 'Administrador',
      username,
      passwordHash,
      role: 'ADMIN',
    },
  })

  console.log(`✅ Usuário admin criado: ${user.username}`)
  console.log('⚠️  Lembre-se de trocar a senha após o primeiro login!')
}

main()
  .catch((err) => {
    console.error('Erro no seed:', err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
