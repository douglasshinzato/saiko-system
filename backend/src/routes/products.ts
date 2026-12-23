import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { prisma } from '../lib/prisma.js'
import { type Answer, changeCatalog } from '../lib/catalog.js'
import { listCategories, resolveCategory } from '../lib/category.js'
import { findDuplicateProduct, isSameProduct } from '../lib/product.js'
import { containsText } from '../lib/search.js'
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

      const text = containsText(search)
      const where = search
        ? {
            OR: [
              { name: text },
              { brand: text },
              { category: text },
              { skus: { some: { sku: text } } },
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
      const { status, body } = await changeCatalog<Answer>(async (tx) => {
        const duplicate = await findDuplicateProduct(tx, request.body)
        if (duplicate) return { status: 409, body: { message: duplicateMessage(duplicate) } }

        const category = await resolveCategory(tx, request.body.category)
        const product = await tx.product.create({ data: { ...request.body, category } })
        return { status: 201, body: product }
      })
      return reply.status(status).send(body)
    },
  )

  app.put(
    '/:id',
    {
      schema: { params: productParamsSchema, body: updateProductSchema },
      onRequest: [requireAdmin],
    },
    async (request, reply) => {
      const { status, body } = await changeCatalog<Answer>(async (tx) => {
        const { id } = request.params

        const currentProduct = await tx.product.findUnique({ where: { id } })
        if (!currentProduct) return { status: 404, body: { message: 'Produto não encontrado.' } }

        // Só confere quando a marca ou o nome mudam, para ainda poder editar a categoria
        // de produtos que já estavam duplicados
        const { brand = currentProduct.brand, name = currentProduct.name } = request.body
        if (!isSameProduct({ brand, name }, currentProduct)) {
          const duplicate = await findDuplicateProduct(tx, { brand, name }, id)
          if (duplicate) return { status: 409, body: { message: duplicateMessage(duplicate) } }
        }

        const category =
          request.body.category && (await resolveCategory(tx, request.body.category, id))
        const product = await tx.product.update({
          where: { id },
          data: { ...request.body, category },
        })
        return { status: 200, body: product }
      })
      return reply.status(status).send(body)
    },
  )

  app.delete(
    '/:id',
    { schema: { params: productParamsSchema }, onRequest: [requireAdmin] },
    async (request, reply) => {
      const { status, body } = await changeCatalog<Answer>(async (tx) => {
        const { id } = request.params

        const product = await tx.product.findUnique({ where: { id } })
        if (!product) return { status: 404, body: { message: 'Produto não encontrado.' } }

        // As chaves estrangeiras exigem apagar primeiro os códigos e os SKUs
        await tx.barcode.deleteMany({ where: { sku: { productId: id } } })
        await tx.sku.deleteMany({ where: { productId: id } })
        await tx.product.delete({ where: { id } })

        return { status: 204 }
      })
      return reply.status(status).send(body)
    },
  )
}
