import { Prisma } from '@prisma/client'
import type { LabelOrderInput } from '../schemas/labelOrder.js'

const PRICE_INCREASE = 1.2 // reajuste de 20%
const RETENTION_DAYS = 30

// O preço reajustado é gravado no pedido: não muda se a regra mudar depois
export function toOrderData({ needsPriceUpdate, price, ...order }: LabelOrderInput) {
  const newPrice = new Prisma.Decimal(price).times(PRICE_INCREASE).toDecimalPlaces(2)
  return { ...order, price, newPrice: needsPriceUpdate ? newPrice : null }
}

// Pedidos concluídos ou cancelados antes desta data já não aparecem e podem ser apagados
export const retentionLimit = () => new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000)
