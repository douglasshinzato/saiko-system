import type { PrismaClient as PrismaClientType } from '@prisma/client'
import pkg from '@prisma/client'
const { PrismaClient } = pkg
import { PrismaNeon } from '@prisma/adapter-neon'

function createPrismaClient(): PrismaClientType {
  const adapter = new PrismaNeon({ connectionString: process.env.DATABASE_URL! })
  return new PrismaClient({ adapter }) as PrismaClientType
}

const globalForPrisma = globalThis as unknown as { prisma: PrismaClientType }

export const prisma = globalForPrisma.prisma ?? createPrismaClient()

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
}
