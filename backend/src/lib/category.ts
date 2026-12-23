import type { Prisma } from '@prisma/client'
import { prisma } from './prisma.js'
import { collapseSpaces, normalize } from './text.js'

// As categorias são as dos produtos cadastrados. Das que diferem só por maiúsculas, acentos
// ou espaços, fica a grafia mais usada; no empate, a do produto mais antigo.
export async function listCategories(
  ignoreProductId?: string,
  db: Prisma.TransactionClient = prisma,
) {
  const spellings = await db.product.groupBy({
    by: ['category'],
    where: { id: { not: ignoreProductId } },
    orderBy: [{ _count: { category: 'desc' } }, { _min: { createdAt: 'asc' } }],
  })
  const categories = new Map<string, string>()
  for (const { category } of spellings) {
    const key = normalize(category)
    if (!categories.has(key)) categories.set(key, collapseSpaces(category))
  }
  return [...categories.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'))
}

// Usa a grafia que os outros produtos já têm, para "anzol" não virar uma categoria ao lado de "Anzol"
export async function resolveCategory(
  db: Prisma.TransactionClient,
  category: string,
  productId?: string,
) {
  const categories = await listCategories(productId, db)
  const key = normalize(category)
  return categories.find((other) => normalize(other) === key) ?? collapseSpaces(category)
}
