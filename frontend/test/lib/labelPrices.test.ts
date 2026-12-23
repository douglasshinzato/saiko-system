import { describe, expect, it } from 'vitest'
import { labelPrices } from '@/lib/labelPrices'

describe('labelPrices', () => {
  it.each([
    // débito, 6x, à vista
    [100, 125, 106.25],
    [105.6, 132, 112.2],
    [37.9, 47.38, 40.27],
    [0.38, 0.48, 0.41],
    [1.2, 1.5, 1.28],
    [1000, 1250, 1062.5],
  ])('débito de %d: %d em 6x e %d à vista', (debit, installments, credit) => {
    expect(labelPrices(debit)).toEqual({ installments, credit, debit })
  })
})
