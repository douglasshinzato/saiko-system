// Mesma regra de frontend/src/lib/labelPrices.ts, que mostra os preços antes da impressão:
// 6x = débito + 25%; crédito à vista = valor em 6x - 15%. As contas são em centavos inteiros.
export function labelPrices(debit: number) {
  const debitCents = Math.round(debit * 100)
  const installmentsCents = Math.round((debitCents * 125) / 100)
  const creditCents = Math.round((installmentsCents * 85) / 100)
  return {
    installments: installmentsCents / 100,
    credit: creditCents / 100,
    debit: debitCents / 100,
  }
}
