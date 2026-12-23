export interface Product {
  id: string
  brand: string
  name: string
  category: string
  skus?: Sku[]
  createdAt: string
  updatedAt: string
}

export interface ProductList {
  products: Product[] // só a página pedida, sem os SKUs
  total: number
  totalPages: number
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

export interface PriceChange {
  id: string
  oldPrice: string
  newPrice: string
  changedBy: string
  createdAt: string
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

export interface User {
  id: string
  name: string
  username: string
  role: 'ADMIN' | 'COLABORADOR'
  isInitial?: boolean // só em GET /users: conta que não pode ser rebaixada nem excluída
  createdAt: string
}

export interface AuthResponse {
  token: string
}

// ── Helpers ──────────────────────────────────────────────────────────────────

// Nome de exibição do SKU: nome do produto + descrição (ex.: "Chinu Sure #7")
export function formatSkuName(productName: string, description: string): string {
  return `${productName} ${description}`
}

export function formatPrice(price: string | number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(price))
}
