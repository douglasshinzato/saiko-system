import { prisma } from './prisma.js'

// "Linha  Náilon" e "linha nailon" são o mesmo texto para a comparação de duplicados
const normalize = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase()

type ProductName = { brand: string; name: string }

export const isSameProduct = (a: ProductName, b: ProductName) =>
  normalize(a.brand) === normalize(b.brand) && normalize(a.name) === normalize(b.name)

// Compara aqui, e não no banco, porque o PostgreSQL só ignora acentos com uma extensão
export async function findDuplicateProduct(product: ProductName, ignoreId?: string) {
  const products = await prisma.product.findMany({
    where: { id: { not: ignoreId } },
    select: { brand: true, name: true, category: true },
  })
  return products.find((other) => isSameProduct(product, other))
}
