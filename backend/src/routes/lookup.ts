import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../hooks/requireAuth.js'
import { lookupParamsSchema } from '../schemas/barcode.js'

export const lookupRoutes: FastifyPluginAsyncZod = async (app) => {
  // GET /lookup/:barcode — acessível a ADMIN e COLABORADOR
  app.get(
    '/:barcode',
    { schema: { params: lookupParamsSchema }, onRequest: [requireAuth] },
    async (request, reply) => {
      const { barcode } = request.params

      const found = await prisma.barcode.findUnique({
        where: { barcode },
        include: {
          sku: {
            include: {
              product: true,
            },
          },
        },
      })

      if (!found) {
        return reply.status(404).send({ message: 'Código de barras não encontrado.' })
      }

      const { sku } = found
      const { product } = sku

      return reply.send({
        sku: {
          id: sku.id,
          sku: sku.sku,
          description: sku.description,
          price: sku.price,
          product: {
            id: product.id,
            brand: product.brand,
            name: product.name,
            category: product.category,
            debitDiscount: product.debitDiscount,
            pixDiscount: product.pixDiscount,
            cashDiscount: product.cashDiscount,
          },
        },
        barcode: found.barcode,
      })
    },
  )
}
