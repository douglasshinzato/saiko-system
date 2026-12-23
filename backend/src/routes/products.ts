import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { prisma } from '../lib/prisma.js'
import { listCategories, resolveCategory } from '../lib/category.js'
import { findDuplicateProduct, isSameProduct } from '../lib/product.js'
import { requireAuth } from '../hooks/requireAuth.js'
import { requireAdmin } from '../hooks/requireAdmin.js'
import {
  createProductSchema,
  updateProductSchema,
  productParamsSchema,
  listProductsQuerySchema,
} from '../schemas/product.js'

const PAGE_SIZE = 20

const duplicateMessage = (product: { brand: string; name: string; category: string }) =>
  `Já existe um produto com esta marca e este nome: ${product.brand} ${product.name} (${product.category}).`

export const productRoutes: FastifyPluginAsyncZod = async (app) => {
  // GET — acessível a todos os usuários autenticados
  app.get(
    '/',
    { schema: { querystring: listProductsQuerySchema }, onRequest: [requireAuth] },
    async (request, reply) => {
      const { page, search } = request.query

      // O Prisma não escapa os curingas do LIKE: sem isto, "%" encontraria qualquer produto
      const contains = search.replace(/[\\%_]/g, '\\$&')
      const where = search
        ? {
            OR: [
              { name: { contains, mode: 'insensitive' as const } },
              { brand: { contains, mode: 'insensitive' as const } },
              { category: { contains, mode: 'insensitive' as const } },
              { skus: { some: { sku: { contains, mode: 'insensitive' as const } } } },
              // Código de barras completo: um trecho curto, como "7", apareceria em quase todos
              { skus: { some: { barcodes: { some: { barcode: search } } } } },
            ],
          }
        : {}

      const [products, total] = await prisma.$transaction([
        prisma.product.findMany({
          where,
          // O id desempata produtos criados no mesmo instante, para não repetir nem pular nenhum
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip: (page - 1) * PAGE_SIZE,
          take: PAGE_SIZE,
        }),
        prisma.product.count({ where }),
      ])

      return reply.send({ products, total, totalPages: Math.ceil(total / PAGE_SIZE) })
    },
  )

  // GET — categorias já usadas, para o cadastro de produto (somente ADMIN)
  app.get('/categories', { onRequest: [requireAdmin] }, async (_request, reply) =>
    reply.send(await listCategories()),
  )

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
      const duplicate = await findDuplicateProduct(request.body)
      if (duplicate) return reply.status(409).send({ message: duplicateMessage(duplicate) })

      const category = await resolveCategory(request.body.category)
      const product = await prisma.product.create({ data: { ...request.body, category } })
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

      // Só confere quando a marca ou o nome mudam, para ainda poder editar a categoria
      // de produtos que já estavam duplicados
      const { brand = currentProduct.brand, name = currentProduct.name } = request.body
      if (!isSameProduct({ brand, name }, currentProduct)) {
        const duplicate = await findDuplicateProduct({ brand, name }, id)
        if (duplicate) return reply.status(409).send({ message: duplicateMessage(duplicate) })
      }

      const category = request.body.category && (await resolveCategory(request.body.category, id))
      const product = await prisma.product.update({
        where: { id },
        data: { ...request.body, category },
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
