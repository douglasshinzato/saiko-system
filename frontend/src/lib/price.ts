import { z } from 'zod'

const MAX_PRICE = 999_999.99 // o mesmo limite da API

// Preço digitado em um campo de texto: aceita vírgula ou ponto nos centavos
export const priceSchema = z
  .string()
  .trim()
  .regex(/^\d+([.,]\d{1,2})?$/, 'Preço inválido (ex: 29,90)')
  .refine((price) => /[1-9]/.test(price), 'Preço inválido: deve ser maior que zero')
  .refine((price) => parsePrice(price) <= MAX_PRICE, 'Preço inválido: o máximo é 999999,99')

export function parsePrice(text: string) {
  return Number(text.replace(',', '.'))
}

// Preço para um campo de texto ou para a etiqueta: "1250,00"
export const priceToInput = (price: string | number) => Number(price).toFixed(2).replace('.', ',')
