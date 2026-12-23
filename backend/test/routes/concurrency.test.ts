import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { buildApp } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { createProduct, createSku } from '../helpers/catalog.js'
import { authHeaders, createUser } from '../helpers/users.js'

let app: FastifyInstance
let headers: { authorization: string }

beforeAll(async () => {
  app = await buildApp()
})
beforeEach(async () => {
  headers = authHeaders(app, await createUser({ username: 'admin', role: 'ADMIN' }))
})
afterAll(() => app.close())

type Call = [method: 'POST' | 'PUT' | 'DELETE', url: string, payload?: object]

// Envia tudo de uma vez e devolve os status em ordem crescente
async function atOnce(...calls: Call[]) {
  const responses = await Promise.all(
    calls.map(([method, url, payload]) => app.inject({ method, url, headers, payload })),
  )
  return responses.map((response) => response.statusCode).sort()
}

it('dois cadastros iguais criam um produto só', async () => {
  const payload = { brand: 'Marine', name: 'Chinu', category: 'Anzol' }
  const call: Call = ['POST', '/products', payload]
  expect(await atOnce(call, call, call)).toEqual([201, 409, 409])
  expect(await prisma.product.count()).toBe(1)
})

it('dois SKUs automáticos ganham códigos diferentes', async () => {
  const { id } = await createProduct()
  const call: Call = ['POST', `/skus/product/${id}`, { description: '#7', price: 10 }]
  expect(await atOnce(call, call)).toEqual([201, 201])
  const skus = await prisma.sku.findMany({ orderBy: { sku: 'asc' } })
  expect(skus.map(({ sku }) => sku)).toEqual(['SHI-CS-7', 'SHI-CS-7-2'])
})

it('excluir os dois últimos SKUs exclui também o produto', async () => {
  const product = await createProduct()
  const a = await createSku(product.id, { sku: 'A' })
  const b = await createSku(product.id, { sku: 'B' })
  expect(await atOnce(['DELETE', `/skus/${a.id}`], ['DELETE', `/skus/${b.id}`])).toEqual([204, 204])
  expect(await prisma.product.count()).toBe(0)
})

it('excluir o mesmo SKU duas vezes responde 404 na segunda', async () => {
  const sku = await createSku((await createProduct()).id)
  const call: Call = ['DELETE', `/skus/${sku.id}`]
  expect(await atOnce(call, call)).toEqual([204, 404])
})

it('duas mudanças de preço ficam em sequência no histórico', async () => {
  const sku = await createSku((await createProduct()).id, { price: 10 })
  const url = `/skus/${sku.id}`
  expect(await atOnce(['PUT', url, { price: 20 }], ['PUT', url, { price: 30 }])).toEqual([200, 200])
  const [first, second] = await prisma.priceChange.findMany({ orderBy: { createdAt: 'asc' } })
  expect(Number(first.oldPrice)).toBe(10)
  expect(second.oldPrice).toEqual(first.newPrice)
})
