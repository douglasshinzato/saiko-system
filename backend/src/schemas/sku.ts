import { z } from 'zod'
import { priceSchema } from './price.js'

export const createSkuSchema = z.object({
  sku: z.string().trim().min(1, 'Código SKU obrigatório').optional(), // sem ele, a API gera um
  description: z.string().trim().min(1, 'Descrição obrigatória'),
  price: priceSchema,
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
