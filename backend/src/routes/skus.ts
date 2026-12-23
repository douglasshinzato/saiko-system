import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { prisma } from '../lib/prisma.js'
import { suggestSkuCode } from '../lib/skuCode.js'
import { requireAuth } from '../hooks/requireAuth.js'
import { requireAdmin } from '../hooks/requireAdmin.js'
import {
  createSkuSchema,
  updateSkuSchema,
  skuParamsSchema,
  skuByProductParamsSchema,
  suggestedCodeQuerySchema,
} from '../schemas/sku.js'

export const skuRoutes: FastifyPluginAsyncZod = async (app) => {
  // GET SKUs de um produto — todos os autenticados
  app.get(
    '/product/:productId',
    { schema: { params: skuByProductParamsSchema }, onRequest: [requireAuth] },
    async (request, reply) => {
      const skus = await prisma.sku.findMany({
        where: { productId: request.params.productId },
        include: { barcodes: true },
        orderBy: { createdAt: 'asc' },
      })
      return reply.send(skus)
    },
  )

  // GET SKU específico — todos os autenticados
  app.get(
    '/:id',
    { schema: { params: skuParamsSchema }, onRequest: [requireAuth] },
    async (request, reply) => {
      const sku = await prisma.sku.findUnique({
        where: { id: request.params.id },
        include: { barcodes: true, product: true },
      })
      if (!sku) return reply.status(404).send({ message: 'SKU não encontrado.' })
      return reply.send(sku)
    },
  )

  // GET — mudanças de preço de um SKU, da mais recente para a mais antiga (somente ADMIN)
  app.get(
    '/:id/price-history',
    { schema: { params: skuParamsSchema }, onRequest: [requireAdmin] },
    async (request, reply) => {
      const changes = await prisma.priceChange.findMany({
        where: { skuId: request.params.id },
        select: { id: true, oldPrice: true, newPrice: true, changedBy: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      })
      return reply.send(changes)
    },
  )

  // GET — código sugerido para um novo SKU do produto (somente ADMIN)
  app.get(
    '/product/:productId/suggested-code',
    {
      schema: { params: skuByProductParamsSchema, querystring: suggestedCodeQuerySchema },
      onRequest: [requireAdmin],
    },
    async (request, reply) => {
      const product = await prisma.product.findUnique({ where: { id: request.params.productId } })
      if (!product) return reply.status(404).send({ message: 'Produto não encontrado.' })
      return reply.send({ sku: await suggestSkuCode(product, request.query.description) })
    },
  )

  // POST — criar SKU em um produto (somente ADMIN)
  app.post(
    '/product/:productId',
    {
      schema: { params: skuByProductParamsSchema, body: createSkuSchema },
      onRequest: [requireAdmin],
    },
    async (request, reply) => {
      const { productId } = request.params

      const product = await prisma.product.findUnique({ where: { id: productId } })
      if (!product) return reply.status(404).send({ message: 'Produto não encontrado.' })

      const code = request.body.sku ?? (await suggestSkuCode(product, request.body.description))

      const existingSku = await prisma.sku.findFirst({
        where: { productId, sku: code },
      })

      if (existingSku) {
        return reply
          .status(409)
          .send({ message: 'Já existe um SKU com este código neste produto.' })
      }

      const sku = await prisma.sku.create({
        data: { ...request.body, sku: code, productId },
        include: { barcodes: true },
      })
      return reply.status(201).send(sku)
    },
  )

  // PUT — atualizar SKU (somente ADMIN)
  app.put(
    '/:id',
    { schema: { params: skuParamsSchema, body: updateSkuSchema }, onRequest: [requireAdmin] },
    async (request, reply) => {
      const currentSku = await prisma.sku.findUnique({
        where: { id: request.params.id },
      })

      if (!currentSku) return reply.status(404).send({ message: 'SKU não encontrado.' })

      if (request.body.sku && request.body.sku !== currentSku.sku) {
        const existingSku = await prisma.sku.findFirst({
          where: { productId: currentSku.productId, sku: request.body.sku },
        })
        if (existingSku) {
          return reply
            .status(409)
            .send({ message: 'Já existe um SKU com este código neste produto.' })
        }
      }

      const sku = await prisma.$transaction(async (tx) => {
        const updated = await tx.sku.update({
          where: { id: request.params.id },
          data: request.body,
          include: { barcodes: true },
        })
        if (!updated.price.equals(currentSku.price)) {
          await tx.priceChange.create({
            data: {
              skuId: updated.id,
              oldPrice: currentSku.price,
              newPrice: updated.price,
              changedBy: request.user.name,
            },
          })
        }
        return updated
      })
      return reply.send(sku)
    },
  )

  // DELETE — excluir SKU. Se for o último do produto, excluir o produto pai também.
  app.delete(
    '/:id',
    { schema: { params: skuParamsSchema }, onRequest: [requireAdmin] },
    async (request, reply) => {
      const { id } = request.params

      const sku = await prisma.sku.findUnique({
        where: { id },
        select: { productId: true },
      })
      if (!sku) return reply.status(404).send({ message: 'SKU não encontrado.' })

      const siblingCount = await prisma.sku.count({
        where: { productId: sku.productId },
      })

      await prisma.$transaction(async (tx) => {
        // Excluir os códigos de barras associados primeiro
        await tx.barcode.deleteMany({ where: { skuId: id } })

        await tx.sku.delete({ where: { id } })

        // ⚠️ Risco crítico: limpeza de órfão — exclui o produto pai se for o último SKU
        if (siblingCount === 1) {
          await tx.product.delete({ where: { id: sku.productId } })
        }
      })

      return reply.status(204).send()
    },
  )
}
