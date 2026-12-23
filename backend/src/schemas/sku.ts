import { z } from 'zod'

export const createSkuSchema = z.object({
  sku: z.string().trim().min(1, 'Código SKU obrigatório'),
  description: z.string().trim().min(1, 'Descrição obrigatória'),
  price: z.number().positive('Preço deve ser positivo'),
})

export const updateSkuSchema = createSkuSchema.partial()

export const skuParamsSchema = z.object({
  id: z.string().uuid(),
})

export const skuByProductParamsSchema = z.object({
  productId: z.string().uuid(),
})

export type CreateSkuInput = z.infer<typeof createSkuSchema>
export type UpdateSkuInput = z.infer<typeof updateSkuSchema>
