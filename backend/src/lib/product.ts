import type { Prisma } from '@prisma/client'
import { normalize } from './text.js'

type ProductName = { brand: string; name: string }

export const isSameProduct = (a: ProductName, b: ProductName) =>
  normalize(a.brand) === normalize(b.brand) && normalize(a.name) === normalize(b.name)

// Compara aqui, e não no banco, porque o PostgreSQL só ignora acentos com uma extensão
export async function findDuplicateProduct(
  db: Prisma.TransactionClient,
  product: ProductName,
  ignoreId?: string,
) {
  const products = await db.product.findMany({
    where: { id: { not: ignoreId } },
    select: { brand: true, name: true, category: true },
  })
  return products.find((other) => isSameProduct(product, other))
}
