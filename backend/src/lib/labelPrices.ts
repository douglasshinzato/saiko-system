// Mesma regra de frontend/src/lib/labelPrices.ts, que mostra os preços antes da impressão:
// 6x = preço cadastrado + 25%; crédito à vista = valor em 6x - 15%; débito = preço cadastrado
// menos o desconto do produto, em porcentagem. As contas são em centavos inteiros.
export function labelPrices(price: number, debitDiscount: number) {
  const priceCents = Math.round(price * 100)
  const installmentsCents = Math.round((priceCents * 125) / 100)
  const creditCents = Math.round((installmentsCents * 85) / 100)
  const debitCents = Math.round((priceCents * (10_000 - Math.round(debitDiscount * 100))) / 10_000)
  return {
    installments: installmentsCents / 100,
    credit: creditCents / 100,
    debit: debitCents / 100,
  }
}
