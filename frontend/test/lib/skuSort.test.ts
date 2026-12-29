import { beforeEach, describe, expect, it } from 'vitest'
import { loadSkuSort, saveSkuSort, sortSkus } from '@/lib/skuSort'
import type { Sku } from '@/types/api'

const sku = (description: string, price = '10', createdAt = '2026-01-01T00:00:00Z'): Sku => ({
  id: description,
  productId: 'p1',
  sku: description,
  description,
  price,
  createdAt,
  debitDiscount: '0',
  pixDiscount: '0',
  cashDiscount: '0',
  updatedAt: createdAt,
})
const descriptions = (skus: Sku[]) => skus.map((s) => s.description)

describe('sortSkus', () => {
  it('por nome, ordena os números pelo valor', () => {
    const skus = [sku('#11'), sku('#7'), sku('#1')]
    expect(descriptions(sortSkus(skus, 'name'))).toEqual(['#1', '#7', '#11'])
  })

  it('por nome, ignora maiúsculas e acentos', () => {
    const skus = [sku('verde'), sku('Água'), sku('azul')]
    expect(descriptions(sortSkus(skus, 'name'))).toEqual(['Água', 'azul', 'verde'])
  })

  it('por preço, compara como número e desempata pelo nome', () => {
    const skus = [sku('C', '100'), sku('B', '9.5'), sku('A', '9.5'), sku('D', '20')]
    expect(descriptions(sortSkus(skus, 'priceAsc'))).toEqual(['A', 'B', 'D', 'C'])
    expect(descriptions(sortSkus(skus, 'priceDesc'))).toEqual(['C', 'D', 'A', 'B'])
  })

  it('por mais recentes, mostra o último cadastrado primeiro', () => {
    const skus = [
      sku('antigo', '10', '2026-01-01T00:00:00Z'),
      sku('novo', '10', '2026-03-01T00:00:00Z'),
      sku('meio', '10', '2026-02-01T00:00:00Z'),
    ]
    expect(descriptions(sortSkus(skus, 'recent'))).toEqual(['novo', 'meio', 'antigo'])
  })

  it('não altera a lista original', () => {
    const skus = [sku('B'), sku('A')]
    sortSkus(skus, 'name')
    expect(descriptions(skus)).toEqual(['B', 'A'])
  })
})

describe('ordenação salva', () => {
  beforeEach(() => localStorage.clear())

  it('começa por nome', () => {
    expect(loadSkuSort()).toBe('name')
  })

  it('lembra a última escolha', () => {
    saveSkuSort('priceDesc')
    expect(loadSkuSort()).toBe('priceDesc')
  })

  it.each(['inexistente', 'toString', ''])('volta para nome se o valor salvo for "%s"', (saved) => {
    localStorage.setItem('saiko-sku-sort', saved)
    expect(loadSkuSort()).toBe('name')
  })
})
