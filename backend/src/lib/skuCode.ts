import { prisma } from './prisma.js'

// "Água 2,5 m" → ["AGUA", "2", "5", "M"]
const words = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean)

const initials = (name: string) => {
  const parts = words(name)
  return parts.length === 1 ? parts[0].slice(0, 3) : parts.map((word) => word[0]).join('')
}

// MARCA-PRODUTO-VARIAÇÃO: Marine, Chinu Sem Farpa, #11 → MAR-CSF-11
export function buildSkuCode(product: { brand: string; name: string }, description: string) {
  const parts = [words(product.brand).join('').slice(0, 3), initials(product.name)]
  return [...parts, ...words(description)].filter(Boolean).join('-') || 'SKU'
}

// Produtos diferentes podem gerar o mesmo código, então ele é comparado com os de todo o catálogo
export async function suggestSkuCode(
  product: { brand: string; name: string },
  description: string,
) {
  const base = buildSkuCode(product, description)
  const similar = await prisma.sku.findMany({
    where: { sku: { startsWith: base, mode: 'insensitive' } },
    select: { sku: true },
  })
  const taken = new Set(similar.map(({ sku }) => sku.toUpperCase()))

  let code = base
  for (let suffix = 2; taken.has(code); suffix++) code = `${base}-${suffix}`
  return code
}
