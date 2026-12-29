import { z } from 'zod'

export const createProductSchema = z.object({
  brand: z.string().trim().min(1, 'Marca obrigatória'),
  name: z.string().trim().min(1, 'Nome obrigatório'),
  category: z.string().trim().min(1, 'Categoria obrigatória'),
})

export const updateProductSchema = createProductSchema.partial()

export const productParamsSchema = z.object({
  id: z.string().uuid(),
})

export const listProductsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  search: z.string().trim().default(''),
})

export type CreateProductInput = z.infer<typeof createProductSchema>
export type UpdateProductInput = z.infer<typeof updateProductSchema>
