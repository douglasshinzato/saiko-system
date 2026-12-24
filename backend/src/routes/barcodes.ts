import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import pkg from '@prisma/client'
const { Prisma } = pkg
import { prisma } from '../lib/prisma.js'
import { changeCatalog } from '../lib/catalog.js'
import { requireAdmin } from '../hooks/requireAdmin.js'
import { requireAuth } from '../hooks/requireAuth.js'
import {
  createBarcodeSchema,
  barcodeParamsSchema,
  barcodeBySkuParamsSchema,
} from '../schemas/barcode.js'

export const barcodeRoutes: FastifyPluginAsyncZod = async (app) => {
  // GET — listar barcodes de um SKU (acessível a autenticados)
  app.get(
    '/sku/:skuId',
    { schema: { params: barcodeBySkuParamsSchema }, onRequest: [requireAuth] },
    async (request, reply) => {
      const barcodes = await prisma.barcode.findMany({
        where: { skuId: request.params.skuId },
        orderBy: { createdAt: 'desc' },
      })
      return reply.send(barcodes)
    },
  )

  // POST — adicionar barcode a um SKU (somente ADMIN)
  app.post(
    '/sku/:skuId',
    {
      schema: { params: barcodeBySkuParamsSchema, body: createBarcodeSchema },
      onRequest: [requireAdmin],
    },
    async (request, reply) => {
      const { skuId } = request.params
      const { barcode } = request.body

      try {
        const created = await changeCatalog(async (tx) => {
          const sku = await tx.sku.findUnique({ where: { id: skuId } })
          return sku && tx.barcode.create({ data: { barcode, skuId } })
        })
        if (!created) return reply.status(404).send({ message: 'SKU não encontrado.' })
        return reply.status(201).send(created)
      } catch (err) {
        // ⚠️ Risco crítico: constraint única — retornar 409 amigável, não erro bruto do banco
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          return reply.status(409).send({
            message: `O código de barras "${barcode}" já está cadastrado em outro SKU.`,
          })
        }
        throw err
      }
    },
  )

  // DELETE — remover barcode (somente ADMIN)
  app.delete(
    '/:id',
    { schema: { params: barcodeParamsSchema }, onRequest: [requireAdmin] },
    async (request, reply) => {
      const { id } = request.params

      const barcode = await prisma.barcode.findUnique({ where: { id } })
      if (!barcode) return reply.status(404).send({ message: 'Código de barras não encontrado.' })

      await prisma.barcode.delete({ where: { id } })
      return reply.status(204).send()
    },
  )
}
