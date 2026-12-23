import { beforeEach, describe, expect, it } from 'vitest'
import {
  BARCODE_SORT_LABELS,
  loadBarcodeSort,
  saveBarcodeSort,
  sortBarcodes,
  type BarcodeSort,
} from '@/lib/barcodeSort'
import { barcode } from '../helpers/catalog'

describe('sortBarcodes', () => {
  const barcodes = [
    barcode({ barcode: 'B1', createdAt: '2026-02-01T00:00:00Z' }),
    barcode({ barcode: '789', createdAt: '2026-03-01T00:00:00Z' }),
    barcode({ barcode: 'A1', createdAt: '2026-01-01T00:00:00Z' }),
    barcode({ barcode: '1234', createdAt: '2026-04-01T00:00:00Z' }),
  ]

  it.each<[BarcodeSort, string[]]>([
    ['recent', ['1234', '789', 'B1', 'A1']],
    ['oldest', ['A1', 'B1', '789', '1234']],
    ['code', ['1234', '789', 'A1', 'B1']],
  ])('ordena por "%s"', (sort, expected) => {
    expect(sortBarcodes(barcodes, sort).map((b) => b.barcode)).toEqual(expected)
  })

  it('não altera a lista original', () => {
    const original = [...barcodes]
    sortBarcodes(barcodes, 'code')
    expect(barcodes).toEqual(original)
  })
})

describe('ordenação salva', () => {
  beforeEach(() => localStorage.clear())

  it('começa pelos mais recentes', () => {
    expect(loadBarcodeSort()).toBe('recent')
  })

  it.each(Object.keys(BARCODE_SORT_LABELS) as BarcodeSort[])('lembra a escolha "%s"', (sort) => {
    saveBarcodeSort(sort)
    expect(loadBarcodeSort()).toBe(sort)
  })

  it.each(['inexistente', 'toString', ''])('ignora o valor salvo "%s"', (saved) => {
    localStorage.setItem('saiko-barcode-sort', saved)
    expect(loadBarcodeSort()).toBe('recent')
  })
})
