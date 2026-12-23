import { z } from 'zod'

export const createBarcodeSchema = z.object({
  barcode: z.string().trim().min(1, 'Código de barras obrigatório'),
})

export const barcodeParamsSchema = z.object({
  id: z.string().uuid(),
})

export const barcodeBySkuParamsSchema = z.object({
  skuId: z.string().uuid(),
})

export const lookupParamsSchema = z.object({
  barcode: z.string().min(1),
})

export type CreateBarcodeInput = z.infer<typeof createBarcodeSchema>
