export interface LabelPrices {
  installments: number // crédito em 6x: débito + 25%
  credit: number // crédito à vista: valor em 6x - 15%
  debit: number
}

// Os três preços da etiqueta, a partir do preço no débito.
// As contas são em centavos inteiros: com decimais, 0,38 + 25% daria 0,47 em vez de 0,48.
export function labelPrices(debit: number): LabelPrices {
  const debitCents = Math.round(debit * 100)
  const installmentsCents = Math.round((debitCents * 125) / 100)
  const creditCents = Math.round((installmentsCents * 85) / 100)
  return {
    installments: installmentsCents / 100,
    credit: creditCents / 100,
    debit: debitCents / 100,
  }
}
