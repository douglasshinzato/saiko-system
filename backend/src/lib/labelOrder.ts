import { Prisma, type LabelOrder } from '@prisma/client'
import type { LabelOrderInput } from '../schemas/labelOrder.js'
import { prisma } from './prisma.js'

const PRICE_INCREASE = 1.2 // reajuste de 20%
const RETENTION_DAYS = 30

// Dados do pedido a gravar, ou null se o SKU informado não existir.
// O preço reajustado é gravado no pedido: não muda se a regra mudar depois.
export async function toOrderData({ needsPriceUpdate, ...input }: LabelOrderInput) {
  const order = { ...input, price: new Prisma.Decimal(input.price) }
  if (input.skuId) {
    const sku = await prisma.sku.findUnique({
      where: { id: input.skuId },
      include: { product: true },
    })
    if (!sku) return null
    order.productName = `${sku.product.name} ${sku.description}`
    order.price = sku.price
  }
  const newPrice = order.price.times(PRICE_INCREASE).toDecimalPlaces(2)
  return { ...order, newPrice: needsPriceUpdate ? newPrice : null }
}

// O preço do catálogo ainda é o do pedido, ou já é o reajustado (por outro pedido)
export const matchesCatalog = (
  { price, newPrice }: Pick<LabelOrder, 'price' | 'newPrice'>,
  catalogPrice: Prisma.Decimal,
) => catalogPrice.equals(price) || (newPrice !== null && catalogPrice.equals(newPrice))

export class CatalogPriceChangedError extends Error {}

// Leva ao catálogo o preço reajustado de um pedido concluído, com o registro no histórico.
// Falha se o preço do SKU mudou depois do pedido, porque a etiqueta sairia com o valor errado.
export async function applyToCatalog(
  tx: Prisma.TransactionClient,
  { skuId, price, newPrice }: LabelOrder,
  changedBy: string,
) {
  if (!skuId) return
  const sku = await tx.sku.findUnique({ where: { id: skuId } })
  if (!sku) return
  if (newPrice && sku.price.equals(newPrice)) return // outro pedido já fez este reajuste
  if (!sku.price.equals(price)) throw new CatalogPriceChangedError()
  if (!newPrice) return

  // Confere o preço de novo na gravação: outro admin pode tê-lo mudado neste instante
  const { count } = await tx.sku.updateMany({
    where: { id: skuId, price },
    data: { price: newPrice },
  })
  if (count === 0) throw new CatalogPriceChangedError()
  await tx.priceChange.create({ data: { skuId, oldPrice: price, newPrice, changedBy } })
}

// Pedidos concluídos ou cancelados antes desta data já não aparecem e podem ser apagados
export const retentionLimit = () => new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000)
