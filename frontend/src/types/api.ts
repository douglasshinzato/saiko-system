export interface Product {
  id: string
  brand: string
  name: string
  category: string
  skus?: Sku[]
  createdAt: string
  updatedAt: string
}

export interface Sku {
  id: string
  productId: string
  sku: string
  description: string
  price: string // Prisma Decimal serializa como string
  barcodes?: Barcode[]
  product?: Product
  createdAt: string
  updatedAt: string
}

export interface Barcode {
  id: string
  skuId: string
  barcode: string
  createdAt: string
}

export interface LookupResult {
  barcode: string
  sku: {
    id: string
    sku: string
    description: string
    price: string
    product: {
      id: string
      brand: string
      name: string
      category: string
    }
  }
}

export interface AuthResponse {
  token: string
}

// ── Helpers ──────────────────────────────────────────────────────────────────

export function formatPrice(price: string | number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(price))
}
