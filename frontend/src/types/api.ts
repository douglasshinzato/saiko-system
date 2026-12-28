export interface Product {
  id: string
  brand: string
  name: string
  category: string
  // Descontos em porcentagem; Prisma Decimal serializa como string
  debitDiscount: string
  pixDiscount: string
  cashDiscount: string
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
      debitDiscount: string
      pixDiscount: string
      cashDiscount: string
    }
  }
}

export type LabelOrderStatus = 'PENDING' | 'COMPLETED' | 'CANCELLED'

export interface LabelOrder {
  id: string
  skuId: string | null // só em pedido de produto do catálogo
  // Preço e desconto atuais do catálogo, só na lista
  sku?: { price: string; product: { debitDiscount: string } } | null
  productName: string
  details: string
  price: string
  newPrice: string | null // só em pedido com reajuste, calculado pela API
  quantity: number
  status: LabelOrderStatus
  notes: string
  userId: string | null // null se a conta foi excluída
  requestedBy: string
  createdAt: string
  printedAt: string | null // última impressão
  closedAt: string | null
}

export interface LabelOrderList {
  orders: LabelOrder[] // só a página pedida
  total: number
  totalPages: number
}

export interface LabelOrderInput {
  skuId: string | null // com ele, a API usa o nome e o preço do catálogo
  productName: string
  details: string
  price: number
  needsPriceUpdate: boolean
  quantity: number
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

export const formatDateTime = (date: string) =>
  new Date(date).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
