import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import type { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import { changeCatalog } from '../lib/catalog.js'
import {
  applyToCatalog,
  CatalogPriceChangedError,
  matchesCatalog,
  retentionLimit,
  toOrderData,
} from '../lib/labelOrder.js'
import { labelTspl } from '../lib/labelTspl.js'
import { printLabels } from '../lib/printQueue.js'
import { containsText } from '../lib/search.js'
import { requireAuth } from '../hooks/requireAuth.js'
import { requireAdmin } from '../hooks/requireAdmin.js'
import {
  completeLabelOrderSchema,
  labelOrderParamsSchema,
  labelOrderSchema,
  listLabelOrdersQuerySchema,
  printLabelOrderSchema,
} from '../schemas/labelOrder.js'

const PAGE_SIZE = 20

const NOT_FOUND = { message: 'Pedido não encontrado.' }
const SKU_NOT_FOUND = { message: 'SKU não encontrado.' }
const NOT_PENDING = { message: 'Este pedido já foi concluído ou cancelado.' }

const PRICE_CHANGED = {
  message: 'O preço do produto mudou depois deste pedido. Cancele e refaça o pedido.',
}

const PRINTER_OFFLINE = {
  message: 'O programa de impressão do computador da loja não está conectado. Nada foi impresso.',
}
const PRINT_UNCONFIRMED = {
  message: 'A impressora não confirmou. Veja se as etiquetas saíram antes de tentar de novo.',
}

type SessionUser = { id: string; role: string }

// O colaborador só alcança os próprios pedidos
const visibleTo = (user: SessionUser): Prisma.LabelOrderWhereInput =>
  user.role === 'ADMIN' ? {} : { userId: user.id }

// Altera o pedido só se ele ainda estiver pendente no momento da gravação, para que duas
// pessoas não concluam e cancelem o mesmo pedido. Devolve null se ele não estiver mais.
async function updatePending(
  id: string,
  data: Prisma.LabelOrderUncheckedUpdateManyInput,
  db: Prisma.TransactionClient = prisma,
) {
  const [order] = await db.labelOrder.updateManyAndReturn({
    where: { id, status: 'PENDING' },
    data,
  })
  return order ?? null
}

export const labelOrderRoutes: FastifyPluginAsyncZod = async (app) => {
  // GET — o ADMIN vê todos os pedidos; o COLABORADOR, só os próprios
  app.get(
    '/',
    { schema: { querystring: listLabelOrdersQuerySchema }, onRequest: [requireAuth] },
    async (request, reply) => {
      const { page, search, status } = request.query
      const text = containsText(search)

      const where: Prisma.LabelOrderWhereInput = {
        ...visibleTo(request.user),
        status,
        AND: [
          { OR: [{ closedAt: null }, { closedAt: { gte: retentionLimit() } }] },
          { OR: [{ productName: text }, { details: text }, { requestedBy: text }] },
        ],
      }

      const [orders, total] = await prisma.$transaction([
        prisma.labelOrder.findMany({
          where,
          // Preço atual, para avisar se mudou, e desconto do produto, para o preço no débito
          include: {
            sku: { select: { price: true, product: { select: { debitDiscount: true } } } },
          },
          // O id desempata pedidos criados no mesmo instante, para não repetir nem pular nenhum
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip: (page - 1) * PAGE_SIZE,
          take: PAGE_SIZE,
        }),
        prisma.labelOrder.count({ where }),
      ])

      return reply.send({ orders, total, totalPages: Math.ceil(total / PAGE_SIZE) })
    },
  )

  // POST — criar pedido. Refazer um pedido antigo é criar outro com os mesmos dados.
  app.post(
    '/',
    { schema: { body: labelOrderSchema }, onRequest: [requireAuth] },
    async (request, reply) => {
      const data = await toOrderData(request.body)
      if (!data) return reply.status(404).send(SKU_NOT_FOUND)

      const [order] = await prisma.$transaction([
        prisma.labelOrder.create({
          data: {
            ...data,
            userId: request.user.id,
            requestedBy: request.user.name,
          },
        }),
        // Aproveita cada novo pedido para apagar os que passaram do prazo
        prisma.labelOrder.deleteMany({ where: { closedAt: { lt: retentionLimit() } } }),
      ])
      return reply.status(201).send(order)
    },
  )

  // PUT — editar um pedido pendente (somente quem o fez, mesmo sendo ADMIN)
  app.put(
    '/:id',
    {
      schema: { params: labelOrderParamsSchema, body: labelOrderSchema },
      onRequest: [requireAuth],
    },
    async (request, reply) => {
      const { id } = request.params

      const current = await prisma.labelOrder.findFirst({
        where: { id, ...visibleTo(request.user) },
      })
      if (!current) return reply.status(404).send(NOT_FOUND)
      if (current.userId !== request.user.id) {
        return reply.status(403).send({ message: 'Só quem fez o pedido pode editá-lo.' })
      }

      const data = await toOrderData(request.body)
      if (!data) return reply.status(404).send(SKU_NOT_FOUND)

      // As etiquetas já impressas podem não valer mais depois da edição
      const order = await updatePending(id, { ...data, printedAt: null })
      if (!order) return reply.status(409).send(NOT_PENDING)
      return reply.send(order)
    },
  )

  // POST — cancelar um pedido pendente (quem o fez ou um ADMIN)
  app.post(
    '/:id/cancel',
    { schema: { params: labelOrderParamsSchema }, onRequest: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params

      const current = await prisma.labelOrder.findFirst({
        where: { id, ...visibleTo(request.user) },
      })
      if (!current) return reply.status(404).send(NOT_FOUND)

      const order = await updatePending(id, { status: 'CANCELLED', closedAt: new Date() })
      if (!order) return reply.status(409).send(NOT_PENDING)
      return reply.send(order)
    },
  )

  // POST — imprimir as etiquetas de um pedido pendente (somente ADMIN). Não conclui o pedido:
  // quem imprime confere as etiquetas antes. O nome enviado só vale para esta impressão.
  app.post(
    '/:id/print',
    {
      schema: { params: labelOrderParamsSchema, body: printLabelOrderSchema },
      onRequest: [requireAdmin],
    },
    async (request, reply) => {
      const order = await prisma.labelOrder.findUnique({
        where: { id: request.params.id },
        include: { sku: { include: { product: true } } },
      })
      if (!order) return reply.status(404).send(NOT_FOUND)
      if (order.status !== 'PENDING') return reply.status(409).send(NOT_PENDING)
      if (order.sku && !matchesCatalog(order, order.sku.price)) {
        return reply.status(409).send(PRICE_CHANGED)
      }

      const price = Number(order.newPrice ?? order.price)
      const debitDiscount = Number(order.sku?.product.debitDiscount ?? 0) // sem SKU, sem desconto
      const outcome = await printLabels(
        labelTspl(request.body.labelName, price, debitDiscount, order.quantity),
      )
      switch (outcome.status) {
        case 'sent':
          // Se o pedido foi editado durante a impressão, estas etiquetas são da versão anterior
          await prisma.labelOrder.updateMany({
            where: {
              id: order.id,
              productName: order.productName,
              price: order.price,
              newPrice: order.newPrice,
              quantity: order.quantity,
            },
            data: { printedAt: new Date() },
          })
          return reply.status(204).send()
        case 'offline':
          return reply.status(503).send(PRINTER_OFFLINE)
        case 'failed':
          return reply.status(502).send({ message: outcome.message })
        case 'unconfirmed':
          return reply.status(504).send(PRINT_UNCONFIRMED)
      }
    },
  )

  // POST — concluir um pedido pendente (somente ADMIN). O reajuste passa a valer no catálogo.
  app.post(
    '/:id/complete',
    {
      schema: { params: labelOrderParamsSchema, body: completeLabelOrderSchema },
      onRequest: [requireAdmin],
    },
    async (request, reply) => {
      const { id } = request.params

      const current = await prisma.labelOrder.findUnique({ where: { id } })
      if (!current) return reply.status(404).send(NOT_FOUND)

      try {
        const order = await changeCatalog(async (tx) => {
          const data = {
            status: 'COMPLETED' as const,
            closedAt: new Date(),
            notes: request.body.notes,
          }
          const completed = await updatePending(id, data, tx)
          if (completed) await applyToCatalog(tx, completed, request.user.name)
          return completed
        })
        if (!order) return reply.status(409).send(NOT_PENDING)
        return reply.send(order)
      } catch (error) {
        if (error instanceof CatalogPriceChangedError) {
          return reply.status(409).send(PRICE_CHANGED)
        }
        throw error
      }
    },
  )
}
