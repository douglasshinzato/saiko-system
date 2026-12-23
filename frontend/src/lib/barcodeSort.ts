import type { Barcode } from '@/types/api'

export const BARCODE_SORT_LABELS = {
  recent: 'Mais recentes',
  oldest: 'Mais antigos',
  code: 'Ordem alfabética',
} as const

export type BarcodeSort = keyof typeof BARCODE_SORT_LABELS

const STORAGE_KEY = 'saiko-barcode-sort'

export function loadBarcodeSort(): BarcodeSort {
  const saved = localStorage.getItem(STORAGE_KEY)
  return saved && Object.hasOwn(BARCODE_SORT_LABELS, saved) ? (saved as BarcodeSort) : 'recent'
}

export function saveBarcodeSort(sort: BarcodeSort) {
  localStorage.setItem(STORAGE_KEY, sort)
}

const comparators: Record<BarcodeSort, (a: Barcode, b: Barcode) => number> = {
  recent: (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  oldest: (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
  code: (a, b) => a.barcode.localeCompare(b.barcode, 'pt-BR'),
}

export function sortBarcodes(barcodes: Barcode[], sort: BarcodeSort): Barcode[] {
  return [...barcodes].sort(comparators[sort])
}
