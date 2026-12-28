import { applyDiscount } from '@/lib/discount'

export interface LabelPrices {
  installments: number // crédito em 6x: preço cadastrado + 25%
  credit: number // crédito à vista: valor em 6x - 15%
  debit: number // preço cadastrado - desconto do produto no débito
}

// Os três preços da etiqueta, a partir do preço cadastrado.
// As contas são em centavos inteiros: com decimais, 0,38 + 25% daria 0,47 em vez de 0,48.
export function labelPrices(price: number, debitDiscount: number): LabelPrices {
  const priceCents = Math.round(price * 100)
  const installmentsCents = Math.round((priceCents * 125) / 100)
  const creditCents = Math.round((installmentsCents * 85) / 100)
  return {
    installments: installmentsCents / 100,
    credit: creditCents / 100,
    debit: applyDiscount(price, debitDiscount),
  }
}
