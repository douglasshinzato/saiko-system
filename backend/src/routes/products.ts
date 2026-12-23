import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../hooks/requireAuth.js'
import { requireAdmin } from '../hooks/requireAdmin.js'
import {
  createProductSchema,
  updateProductSchema,
  productParamsSchema,
} from '../schemas/product.js'

export const productRoutes: FastifyPluginAsyncZod = async (app) => {
  // GET — acessível a todos os usuários autenticados
  app.get('/', { onRequest: [requireAuth] }, async (_request, reply) => {
    const products = await prisma.product.findMany({
      orderBy: { brand: 'asc' },
      include: { skus: { include: { barcodes: true } } },
    })
    return reply.send(products)
  })

  app.get(
    '/:id',
    { schema: { params: productParamsSchema }, onRequest: [requireAuth] },
    async (request, reply) => {
      const product = await prisma.product.findUnique({
        where: { id: request.params.id },
        include: { skus: { include: { barcodes: true } } },
      })
      if (!product) return reply.status(404).send({ message: 'Produto não encontrado.' })
      return reply.send(product)
    },
  )

  // POST, PUT, DELETE — somente ADMIN
  app.post(
    '/',
    { schema: { body: createProductSchema }, onRequest: [requireAdmin] },
    async (request, reply) => {
      const product = await prisma.product.create({ data: request.body })
      return reply.status(201).send(product)
    },
  )

  app.put(
    '/:id',
    {
      schema: { params: productParamsSchema, body: updateProductSchema },
      onRequest: [requireAdmin],
    },
    async (request, reply) => {
      const { id } = request.params

      const currentProduct = await prisma.product.findUnique({ where: { id } })
      if (!currentProduct) return reply.status(404).send({ message: 'Produto não encontrado.' })

      const product = await prisma.product.update({
        where: { id },
        data: request.body,
      })
      return reply.send(product)
    },
  )

  app.delete(
    '/:id',
    { schema: { params: productParamsSchema }, onRequest: [requireAdmin] },
    async (request, reply) => {
      const { id } = request.params

      const product = await prisma.product.findUnique({ where: { id } })
      if (!product) return reply.status(404).send({ message: 'Produto não encontrado.' })

      // As chaves estrangeiras exigem apagar primeiro os códigos e os SKUs
      await prisma.$transaction([
        prisma.barcode.deleteMany({ where: { sku: { productId: id } } }),
        prisma.sku.deleteMany({ where: { productId: id } }),
        prisma.product.delete({ where: { id } }),
      ])

      return reply.status(204).send()
    },
  )
}
