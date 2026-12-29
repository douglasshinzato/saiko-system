import { z } from 'zod'
import { parsePrice } from '@/lib/price'

// Formas de pagamento com desconto, na ordem em que aparecem nas telas
export const DISCOUNTS = [
  { key: 'debitDiscount', label: 'Débito' },
  { key: 'pixDiscount', label: 'Pix' },
  { key: 'cashDiscount', label: 'Dinheiro' },
] as const

// Porcentagem digitada em um campo de texto: aceita vírgula ou ponto, e vazio vale 0.
// O limite, menor que 100, é o mesmo da API.
export const discountSchema = z
  .string()
  .trim()
  .regex(/^(\d{1,2}([.,]\d{1,2})?)?$/, 'Inválido (ex: 5 ou 7,5)')
  .transform(parsePrice)

// Preço com o desconto, em centavos inteiros
export const applyDiscount = (price: number, discount: number) =>
  Math.round((Math.round(price * 100) * (10_000 - Math.round(discount * 100))) / 10_000) / 100

// "7.5" vira "7,5"
export const formatDiscount = (discount: string) => String(Number(discount)).replace('.', ',')
