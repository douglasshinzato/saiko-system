import { describe, expect, it } from 'vitest'
import { formatPrice, formatSkuName } from '@/types/api'

// O Intl usa um espaço não separável entre "R$" e o valor
const price = (value: string | number) => formatPrice(value).replace(/\s/g, ' ')

describe('formatPrice', () => {
  it.each([
    ['29.9', 'R$ 29,90'],
    ['5', 'R$ 5,00'],
    [0.5, 'R$ 0,50'],
    ['1234.56', 'R$ 1.234,56'],
    ['1234567.8', 'R$ 1.234.567,80'],
  ])('mostra %s como %s', (value, expected) => {
    expect(price(value)).toBe(expected)
  })
})

describe('formatSkuName', () => {
  it('junta o nome do produto e a descrição', () => {
    expect(formatSkuName('Chinu Sure', '#7')).toBe('Chinu Sure #7')
  })
})
