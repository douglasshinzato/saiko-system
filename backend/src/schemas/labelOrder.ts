import { z } from 'zod'

export const labelOrderSchema = z.object({
  // Com o SKU, o nome e o preço vêm do catálogo, e não do que foi enviado
  skuId: z.string().uuid().nullable().default(null),
  productName: z.string().trim().min(1, 'Nome do produto obrigatório'),
  details: z.string().trim().default(''),
  price: z
    .number()
    .min(0.01, 'Preço deve ser positivo')
    .max(999_999.99, 'Preço deve ser menor que R$ 1.000.000'),
  needsPriceUpdate: z.boolean(),
  quantity: z
    .number()
    .int('Quantidade deve ser um número inteiro')
    .min(1, 'Quantidade deve ser pelo menos 1')
    .max(1000, 'Quantidade deve ser no máximo 1.000'),
})

export const completeLabelOrderSchema = z.object({
  notes: z.string().trim().default(''),
})

export const labelOrderParamsSchema = z.object({
  id: z.string().uuid(),
})

export const listLabelOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  search: z.string().trim().default(''),
  status: z.enum(['PENDING', 'COMPLETED', 'CANCELLED']).optional(),
})

export type LabelOrderInput = z.infer<typeof labelOrderSchema>
