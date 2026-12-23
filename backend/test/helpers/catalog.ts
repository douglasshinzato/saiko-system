import { prisma } from '../../src/lib/prisma.js'

export const UNKNOWN_ID = '11111111-1111-4111-8111-111111111111'

export function createProduct(data: { brand?: string; name?: string; category?: string } = {}) {
  const { brand = 'Shimano', name = 'Chinu Sure', category = 'Anzol' } = data
  return prisma.product.create({ data: { brand, name, category } })
}

export function createSku(
  productId: string,
  data: { sku?: string; description?: string; price?: number; barcodes?: string[] } = {},
) {
  const { sku = 'CS-7', description = '#7', price = 29.9, barcodes = [] } = data
  return prisma.sku.create({
    data: {
      productId,
      sku,
      description,
      price,
      barcodes: { create: barcodes.map((barcode) => ({ barcode })) },
    },
  })
}
