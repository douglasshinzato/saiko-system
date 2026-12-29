import type { Prisma } from '@prisma/client'
import { prisma } from '../../src/lib/prisma.js'

export const UNKNOWN_ID = '11111111-1111-4111-8111-111111111111'

export function createProduct(data: Partial<Prisma.ProductCreateInput> = {}) {
  const { brand = 'Shimano', name = 'Chinu Sure', category = 'Anzol', ...rest } = data
  return prisma.product.create({ data: { brand, name, category, ...rest } })
}

export function createSku(
  productId: string,
  data: Partial<Omit<Prisma.SkuUncheckedCreateInput, 'barcodes'>> & { barcodes?: string[] } = {},
) {
  const { sku = 'CS-7', description = '#7', price = 29.9, barcodes = [], ...rest } = data
  return prisma.sku.create({
    data: {
      productId,
      sku,
      description,
      price,
      ...rest,
      barcodes: { create: barcodes.map((barcode) => ({ barcode })) },
    },
  })
}
