import { describe, expect, it } from 'vitest'
import { labelPrices } from '@/lib/labelPrices'

describe('labelPrices', () => {
  it.each([
    // preço, 6x, à vista
    [100, 125, 106.25],
    [105.6, 132, 112.2],
    [37.9, 47.38, 40.27],
    [0.38, 0.48, 0.41],
    [1.2, 1.5, 1.28],
    [1000, 1250, 1062.5],
  ])('sem desconto, preço de %d: %d em 6x e %d à vista', (debit, installments, credit) => {
    expect(labelPrices(debit, 0)).toEqual({ installments, credit, debit })
  })

  it.each([
    // preço, desconto, débito
    [100, 5, 95],
    [29.9, 7.5, 27.66],
    [0.3, 5, 0.29],
    [999_999.99, 0.01, 999_899.99],
  ])('preço de %d com %d%% de desconto: %d no débito, sem mudar o crédito', (price, off, debit) => {
    expect(labelPrices(price, off)).toEqual({ ...labelPrices(price, 0), debit })
  })
})
