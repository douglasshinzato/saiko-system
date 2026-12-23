import { afterAll, beforeEach } from 'vitest'
import { prisma } from '../src/lib/prisma.js'

// Cada teste começa com o banco vazio
beforeEach(async () => {
  await prisma.barcode.deleteMany()
  await prisma.sku.deleteMany()
  await prisma.product.deleteMany()
  await prisma.labelOrder.deleteMany()
  await prisma.user.deleteMany()
})

afterAll(async () => {
  await prisma.$disconnect()
})
