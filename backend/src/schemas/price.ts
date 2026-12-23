import { z } from 'zod'

// Limite que também barra um código de barras colado no campo de preço.
// A mesma regra está em frontend/src/lib/price.ts.
export const priceSchema = z
  .number()
  .min(0.01, 'Preço deve ser de pelo menos R$ 0,01')
  .max(999_999.99, 'Preço deve ser menor que R$ 1.000.000')
