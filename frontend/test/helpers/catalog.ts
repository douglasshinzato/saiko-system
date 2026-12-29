import type { Barcode, Product, Sku } from '@/types/api'

const createdAt = '2026-01-15T12:00:00.000Z'

export const product = (data: Partial<Product> = {}): Product => ({
  id: 'p1',
  brand: 'Shimano',
  name: 'Chinu Sure',
  category: 'Anzol',
  debitDiscount: '0',
  pixDiscount: '0',
  cashDiscount: '0',
  createdAt,
  updatedAt: createdAt,
  ...data,
})

export const sku = (data: Partial<Sku> = {}): Sku => ({
  id: 's1',
  productId: 'p1',
  sku: 'CS-7',
  description: '#7',
  price: '29.9',
  barcodes: [],
  createdAt,
  updatedAt: createdAt,
  ...data,
})

export const barcode = (data: Partial<Barcode> = {}): Barcode => ({
  id: 'b1',
  skuId: 's1',
  barcode: '789',
  createdAt,
  ...data,
})
