import type { Sku } from '@/types/api'

export const SKU_SORT_LABELS = {
  name: 'Nome (A–Z)',
  priceAsc: 'Menor preço',
  priceDesc: 'Maior preço',
  recent: 'Mais recentes',
} as const

export type SkuSort = keyof typeof SKU_SORT_LABELS

const STORAGE_KEY = 'saiko-sku-sort'

export function loadSkuSort(): SkuSort {
  const saved = localStorage.getItem(STORAGE_KEY)
  return saved && Object.hasOwn(SKU_SORT_LABELS, saved) ? (saved as SkuSort) : 'name'
}

export function saveSkuSort(sort: SkuSort) {
  localStorage.setItem(STORAGE_KEY, sort)
}

// numeric: "#7" vem antes de "#11"
const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })

// Os SKUs são sempre do mesmo produto, então ordenar pela descrição equivale a ordenar pelo nome de exibição
const byName = (a: Sku, b: Sku) => collator.compare(a.description, b.description)

const comparators: Record<SkuSort, (a: Sku, b: Sku) => number> = {
  name: byName,
  priceAsc: (a, b) => Number(a.price) - Number(b.price) || byName(a, b),
  priceDesc: (a, b) => Number(b.price) - Number(a.price) || byName(a, b),
  recent: (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
}

export function sortSkus(skus: Sku[], sort: SkuSort): Sku[] {
  return [...skus].sort(comparators[sort])
}
