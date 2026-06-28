import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import pkg from '@prisma/client'
const { Prisma } = pkg
import { prisma } from '../lib/prisma.js'
import { requireAdmin } from '../hooks/requireAdmin.js'
import {
  createBarcodeSchema,
  barcodeParamsSchema,
  barcodeBySkuParamsSchema,
} from '../schemas/barcode.js'

export const barcodeRoutes: FastifyPluginAsyncZod = async (app) => {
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
        const created = await prisma.barcode.create({
          data: { barcode, skuId },
        })
        return reply.status(201).send(created)
      } catch (err) {
        // ⚠️ Risco crítico: constraint única — retornar 409 amigável, não erro bruto do banco
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002'
        ) {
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
      await prisma.barcode.delete({ where: { id: request.params.id } })
      return reply.status(204).send()
    },
  )
}
