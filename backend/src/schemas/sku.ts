import { z } from 'zod'
import { priceSchema } from './price.js'

// Porcentagem de desconto. A mesma regra está em frontend/src/lib/discount.ts.
// Sem ela, o banco grava 0 ao criar; um default aqui zeraria o desconto a cada edição parcial.
const discountSchema = z
  .number()
  .min(0, 'Desconto não pode ser negativo')
  .max(99.99, 'Desconto deve ser menor que 100%')
  .optional()

export const createSkuSchema = z.object({
  sku: z.string().trim().min(1, 'Código SKU obrigatório').optional(), // sem ele, a API gera um
  description: z.string().trim().min(1, 'Descrição obrigatória'),
  price: priceSchema,
  debitDiscount: discountSchema,
  pixDiscount: discountSchema,
  cashDiscount: discountSchema,
})

export const updateSkuSchema = createSkuSchema.partial()

export const skuParamsSchema = z.object({
  id: z.string().uuid(),
})

export const skuByProductParamsSchema = z.object({
  productId: z.string().uuid(),
})

export const suggestedCodeQuerySchema = z.object({
  description: z.string().trim().min(1, 'Descrição obrigatória'),
})

export type CreateSkuInput = z.infer<typeof createSkuSchema>
export type UpdateSkuInput = z.infer<typeof updateSkuSchema>
