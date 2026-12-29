import { z } from 'zod'

// Porcentagem de desconto. A mesma regra está em frontend/src/lib/discount.ts.
// Sem ela, o banco grava 0 ao criar; um default aqui zeraria o desconto a cada edição parcial.
const discountSchema = z
  .number()
  .min(0, 'Desconto não pode ser negativo')
  .max(99.99, 'Desconto deve ser menor que 100%')
  .optional()

export const createProductSchema = z.object({
  brand: z.string().trim().min(1, 'Marca obrigatória'),
  name: z.string().trim().min(1, 'Nome obrigatório'),
  category: z.string().trim().min(1, 'Categoria obrigatória'),
  debitDiscount: discountSchema,
  pixDiscount: discountSchema,
  cashDiscount: discountSchema,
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
