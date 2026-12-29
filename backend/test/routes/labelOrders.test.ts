import type { FastifyInstance } from 'fastify'
import type { LabelOrder, User } from '@prisma/client'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { UNKNOWN_ID, createProduct, createSku } from '../helpers/catalog.js'
import { authHeaders, createUser } from '../helpers/users.js'

let app: FastifyInstance
let admin: User
let joao: User
let maria: User

beforeAll(async () => {
  app = await buildApp()
})
beforeEach(async () => {
  admin = await createUser({ username: 'admin', name: 'Conceição', role: 'ADMIN' })
  joao = await createUser({ username: 'joao', name: 'João' })
  maria = await createUser({ username: 'maria', name: 'Maria' })
})
afterAll(() => app.close())

const NOT_FOUND = { message: 'Pedido não encontrado.' }
const NOT_PENDING = { message: 'Este pedido já foi concluído ou cancelado.' }
const payload = { productName: 'Chinu Sure #7', price: 29.9, needsPriceUpdate: false, quantity: 3 }

const send = (method: 'GET' | 'POST' | 'PUT', user: User, path = '', body?: object) =>
  app.inject({
    method,
    url: `/label-orders${path}`,
    headers: authHeaders(app, user),
    payload: body,
  })

const createOrder = async (user: User, data: object = {}): Promise<LabelOrder> => {
  const response = await send('POST', user, '', { ...payload, ...data })
  expect(response.statusCode).toBe(201)
  return response.json()
}
const listNames = async (user: User, query = '') => {
  const { orders } = (await send('GET', user, query)).json<{ orders: LabelOrder[] }>()
  return orders.map((order) => order.productName)
}
const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000)

describe('POST /label-orders', () => {
  it('cria um pedido pendente em nome de quem pediu', async () => {
    const order = await createOrder(joao, { productName: ' Chinu Sure #7 ', details: ' Azul ' })
    expect(order).toMatchObject({
      productName: 'Chinu Sure #7',
      details: 'Azul',
      price: '29.9',
      newPrice: null,
      quantity: 3,
      status: 'PENDING',
      userId: joao.id,
      requestedBy: 'João',
      closedAt: null,
    })
  })

  it.each([
    [100, '120'],
    [1.2, '1.44'], // no Price Tagger, o arredondamento baixava para R$ 1,00
    [37.9, '45.48'],
    [0.03, '0.04'],
    [999_999.99, '1199999.99'],
  ])('com reajuste, R$ %d vira %s', async (price, newPrice) => {
    expect(await createOrder(joao, { price, needsPriceUpdate: true })).toMatchObject({ newPrice })
  })

  it.each([
    ['sem nome', { productName: '  ' }],
    ['com preço zero', { price: 0 }],
    ['com preço alto demais', { price: 1_000_000 }],
    ['sem dizer se há reajuste', { needsPriceUpdate: undefined }],
    ['com quantidade zero', { quantity: 0 }],
    ['com quantidade fracionada', { quantity: 1.5 }],
    ['com quantidade alta demais', { quantity: 1001 }],
  ])('recusa um pedido %s', async (_case, data) => {
    const response = await send('POST', joao, '', { ...payload, ...data })
    expect(response.statusCode).toBe(400)
    expect(await prisma.labelOrder.count()).toBe(0)
  })

  it('apaga os pedidos encerrados há mais de 30 dias e mantém os outros', async () => {
    const base = { productName: 'x', price: 1, quantity: 1, requestedBy: 'João' }
    await prisma.labelOrder.createMany({
      data: [
        { ...base, productName: 'concluído há 31', status: 'COMPLETED', closedAt: daysAgo(31) },
        { ...base, productName: 'cancelado há 31', status: 'CANCELLED', closedAt: daysAgo(31) },
        { ...base, productName: 'concluído há 29', status: 'COMPLETED', closedAt: daysAgo(29) },
        { ...base, productName: 'pendente antigo', createdAt: daysAgo(90) },
      ],
    })
    // Já não aparecem, mesmo antes de serem apagados
    expect(await listNames(admin)).toEqual(['concluído há 29', 'pendente antigo'])

    await createOrder(joao, { productName: 'novo' })

    const kept = await prisma.labelOrder.findMany({ orderBy: { productName: 'asc' } })
    expect(kept.map((order) => order.productName)).toEqual([
      'concluído há 29',
      'novo',
      'pendente antigo',
    ])
  })
})

describe('GET /label-orders', () => {
  it('o colaborador vê só os próprios pedidos; o administrador vê todos, do mais recente ao mais antigo', async () => {
    await createOrder(joao, { productName: 'do João' })
    await createOrder(maria, { productName: 'da Maria' })
    expect(await listNames(joao)).toEqual(['do João'])
    expect(await listNames(maria)).toEqual(['da Maria'])
    expect(await listNames(admin)).toEqual(['da Maria', 'do João'])
  })

  it('a busca do colaborador também não alcança os pedidos dos outros', async () => {
    await createOrder(maria)
    expect(await listNames(joao, '?search=chinu')).toEqual([])
  })

  it('busca por produto, detalhes e solicitante, sem diferenciar maiúsculas', async () => {
    await createOrder(joao, { productName: 'Vara', details: '6-12lb' })
    await createOrder(maria, { productName: 'Molinete' })
    expect(await listNames(admin, '?search=VARA')).toEqual(['Vara'])
    expect(await listNames(admin, '?search=12LB')).toEqual(['Vara'])
    expect(await listNames(admin, '?search=maria')).toEqual(['Molinete'])
    expect(await listNames(admin, '?search=%25')).toEqual([])
  })

  it('filtra pelo status', async () => {
    const cancelled = await createOrder(joao, { productName: 'cancelado' })
    await createOrder(joao, { productName: 'pendente' })
    await send('POST', joao, `/${cancelled.id}/cancel`)
    expect(await listNames(admin, '?status=PENDING')).toEqual(['pendente'])
    expect(await listNames(admin, '?status=CANCELLED')).toEqual(['cancelado'])
    expect((await send('GET', admin, '?status=OUTRO')).statusCode).toBe(400)
  })

  it('divide em páginas de 20', async () => {
    await prisma.labelOrder.createMany({
      data: Array.from({ length: 21 }, (_, i) => ({
        productName: `Produto ${i}`,
        price: 1,
        quantity: 1,
        requestedBy: 'João',
      })),
    })
    const first = (await send('GET', admin)).json()
    const second = (await send('GET', admin, '?page=2')).json()
    expect(first).toMatchObject({ total: 21, totalPages: 2 })
    const ids = [...first.orders, ...second.orders].map((order: LabelOrder) => order.id)
    expect(new Set(ids).size).toBe(21)
  })
})

describe('PUT /label-orders/:id', () => {
  it('quem fez o pedido o edita, e o reajuste é refeito', async () => {
    const { id } = await createOrder(joao, { details: 'Azul', needsPriceUpdate: true })
    const changed = await send('PUT', joao, `/${id}`, {
      ...payload,
      price: 50,
      needsPriceUpdate: true,
    })
    expect(changed.statusCode).toBe(200)
    expect(changed.json()).toMatchObject({ price: '50', newPrice: '60', details: '' })

    const withoutUpdate = await send('PUT', joao, `/${id}`, payload)
    expect(withoutUpdate.json()).toMatchObject({ newPrice: null })
  })

  it('o administrador não edita o pedido de outra pessoa', async () => {
    const { id } = await createOrder(joao)
    const response = await send('PUT', admin, `/${id}`, payload)
    expect(response.statusCode).toBe(403)
    expect(response.json()).toEqual({ message: 'Só quem fez o pedido pode editá-lo.' })
  })
})

describe('POST /label-orders/:id/cancel', () => {
  it.each([
    ['quem fez o pedido', () => joao],
    ['o administrador', () => admin],
  ])('%s cancela', async (_case, user) => {
    const { id } = await createOrder(joao)
    const response = await send('POST', user(), `/${id}/cancel`)
    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({ status: 'CANCELLED', closedAt: expect.any(String) })
  })
})

describe('POST /label-orders/:id/complete', () => {
  it('conclui com as observações e mantém o preço reajustado', async () => {
    const { id } = await createOrder(joao, { price: 100, needsPriceUpdate: true })
    const response = await send('POST', admin, `/${id}/complete`, { notes: ' Entregue ' })
    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      status: 'COMPLETED',
      notes: 'Entregue',
      newPrice: '120',
      closedAt: expect.any(String),
    })
  })

  it('só uma de duas ações simultâneas vale', async () => {
    const { id } = await createOrder(joao)
    const responses = await Promise.all([
      send('POST', admin, `/${id}/complete`, {}),
      send('POST', joao, `/${id}/cancel`),
    ])
    expect(responses.map((r) => r.statusCode).sort()).toEqual([200, 409])
  })
})

describe('regras comuns', () => {
  const actions = [
    ['PUT', '', payload],
    ['POST', '/cancel', undefined],
    ['POST', '/complete', {}],
  ] as const

  it.each(actions)('%s %s responde 404 para um pedido inexistente', async (method, path, body) => {
    const response = await send(method, admin, `/${UNKNOWN_ID}${path}`, body)
    expect(response.statusCode).toBe(404)
    expect(response.json()).toEqual(NOT_FOUND)
  })

  it.each(actions.slice(0, 2))(
    '%s %s esconde do colaborador o pedido de outra pessoa',
    async (method, path, body) => {
      const { id } = await createOrder(maria)
      const response = await send(method, joao, `/${id}${path}`, body)
      expect(response.statusCode).toBe(404)
      expect(response.json()).toEqual(NOT_FOUND)
    },
  )

  it.each(actions)('%s %s recusa um pedido já encerrado', async (method, path, body) => {
    const { id } = await createOrder(admin)
    await send('POST', admin, `/${id}/cancel`)
    const response = await send(method, admin, `/${id}${path}`, body)
    expect(response.statusCode).toBe(409)
    expect(response.json()).toEqual(NOT_PENDING)
    expect(await prisma.labelOrder.findUnique({ where: { id } })).toMatchObject({
      status: 'CANCELLED',
    })
  })

  it('o pedido continua legível depois que a conta é excluída', async () => {
    const { id } = await createOrder(joao)
    await prisma.user.delete({ where: { id: joao.id } })
    expect(await prisma.labelOrder.findUnique({ where: { id } })).toMatchObject({
      userId: null,
      requestedBy: 'João',
    })
  })
})

describe('pedido de um SKU', () => {
  const PRICE_CHANGED = {
    message: 'O preço do produto mudou depois deste pedido. Cancele e refaça o pedido.',
  }
  const newSku = async (price = 100) => createSku((await createProduct()).id, { price })
  const priceOf = async (id: string) =>
    Number((await prisma.sku.findUniqueOrThrow({ where: { id } })).price)
  const complete = (id: string) => send('POST', admin, `/${id}/complete`, {})

  it('usa o nome e o preço do catálogo, e não os enviados', async () => {
    const sku = await newSku()
    const order = await createOrder(joao, {
      skuId: sku.id,
      productName: 'Outro nome',
      price: 1,
      needsPriceUpdate: true,
    })
    expect(order).toMatchObject({
      skuId: sku.id,
      productName: 'Chinu Sure #7',
      price: '100',
      newPrice: '120',
    })
    expect(await priceOf(sku.id)).toBe(100) // só muda na conclusão
  })

  it('responde 404 para um SKU inexistente, ao criar e ao editar', async () => {
    const { id } = await createOrder(joao)
    const body = { ...payload, skuId: UNKNOWN_ID }
    for (const response of [
      await send('POST', joao, '', body),
      await send('PUT', joao, `/${id}`, body),
    ]) {
      expect(response.statusCode).toBe(404)
      expect(response.json()).toEqual({ message: 'SKU não encontrado.' })
    }
  })

  it('concluir um reajuste atualiza o preço e o histórico, em nome do administrador', async () => {
    const sku = await newSku()
    const { id } = await createOrder(joao, { skuId: sku.id, needsPriceUpdate: true })
    expect((await complete(id)).statusCode).toBe(200)
    expect(await priceOf(sku.id)).toBe(120)
    const changes = await prisma.priceChange.findMany({ where: { skuId: sku.id } })
    expect(JSON.parse(JSON.stringify(changes))).toMatchObject([
      { oldPrice: '100', newPrice: '120', changedBy: 'Conceição' },
    ])
  })

  it('concluir sem reajuste não mexe no preço', async () => {
    const sku = await newSku()
    const { id } = await createOrder(joao, { skuId: sku.id })
    expect((await complete(id)).statusCode).toBe(200)
    expect(await priceOf(sku.id)).toBe(100)
    expect(await prisma.priceChange.count()).toBe(0)
  })

  it('dois pedidos de reajuste do mesmo SKU aumentam o preço uma vez só', async () => {
    const sku = await newSku()
    const first = await createOrder(joao, { skuId: sku.id, needsPriceUpdate: true })
    const second = await createOrder(maria, { skuId: sku.id, needsPriceUpdate: true })
    expect((await complete(first.id)).statusCode).toBe(200)
    expect((await complete(second.id)).statusCode).toBe(200)
    expect(await priceOf(sku.id)).toBe(120)
    expect(await prisma.priceChange.count()).toBe(1)
  })

  it.each([true, false])(
    'com reajuste %s, não conclui se o preço do catálogo mudou depois do pedido',
    async (needsPriceUpdate) => {
      const sku = await newSku()
      const { id } = await createOrder(joao, { skuId: sku.id, needsPriceUpdate })
      await prisma.sku.update({ where: { id: sku.id }, data: { price: 150 } })

      const response = await complete(id)

      expect(response.statusCode).toBe(409)
      expect(response.json()).toEqual(PRICE_CHANGED)
      expect(await priceOf(sku.id)).toBe(150)
      expect(await prisma.labelOrder.findUnique({ where: { id } })).toMatchObject({
        status: 'PENDING',
      })
    },
  )

  it('editar o pedido traz o preço atual do catálogo', async () => {
    const sku = await newSku()
    const { id } = await createOrder(joao, { skuId: sku.id })
    await prisma.sku.update({ where: { id: sku.id }, data: { price: 150 } })
    const { orders } = (await send('GET', joao)).json()
    expect(orders).toMatchObject([
      { price: '100', sku: { price: '150', product: { debitDiscount: '0' } } },
    ])

    const response = await send('PUT', joao, `/${id}`, { ...payload, skuId: sku.id })
    expect(response.json()).toMatchObject({ price: '150' })
    expect((await complete(id)).statusCode).toBe(200)
  })

  it('o pedido continua, sem ligação, depois que o SKU é excluído', async () => {
    const sku = await newSku()
    const { id } = await createOrder(joao, { skuId: sku.id, needsPriceUpdate: true })
    const headers = authHeaders(app, admin)
    await app.inject({ method: 'DELETE', url: `/skus/${sku.id}`, headers })
    expect((await complete(id)).json()).toMatchObject({
      skuId: null,
      productName: 'Chinu Sure #7',
      status: 'COMPLETED',
    })
  })
})
