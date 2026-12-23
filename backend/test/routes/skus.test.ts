import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { UNKNOWN_ID, createProduct, createSku } from '../helpers/catalog.js'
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

const DUPLICATE = { message: 'Já existe um SKU com este código neste produto.' }
const NOT_FOUND = { message: 'SKU não encontrado.' }

const get = (url: string) => app.inject({ method: 'GET', url, headers })
const post = (productId: string, payload: object) =>
  app.inject({ method: 'POST', url: `/skus/product/${productId}`, headers, payload })
const put = (id: string, payload: object) =>
  app.inject({ method: 'PUT', url: `/skus/${id}`, headers, payload })
const remove = (id: string) => app.inject({ method: 'DELETE', url: `/skus/${id}`, headers })

describe('GET /skus/product/:productId', () => {
  it('lista só os SKUs do produto, com os códigos de barras', async () => {
    const product = await createProduct()
    const other = await createProduct({ name: 'Outro' })
    await createSku(product.id, { sku: 'A', barcodes: ['789'] })
    await createSku(product.id, { sku: 'B' })
    await createSku(other.id, { sku: 'C' })

    const response = await get(`/skus/product/${product.id}`)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject([
      { sku: 'A', barcodes: [{ barcode: '789' }] },
      { sku: 'B', barcodes: [] },
    ])
  })
})

describe('GET /skus/:id', () => {
  it('devolve o SKU com o produto e os códigos de barras', async () => {
    const product = await createProduct()
    const sku = await createSku(product.id, { barcodes: ['789'] })

    const response = await get(`/skus/${sku.id}`)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      id: sku.id,
      product: { id: product.id, name: 'Chinu Sure' },
      barcodes: [{ barcode: '789' }],
    })
  })

  it('responde 404 para um SKU inexistente', async () => {
    const response = await get(`/skus/${UNKNOWN_ID}`)
    expect(response.statusCode).toBe(404)
    expect(response.json()).toEqual(NOT_FOUND)
  })
})

describe('POST /skus/product/:productId', () => {
  const payload = { sku: 'CS-7', description: '#7', price: 29.9 }

  it('cria o SKU no produto e guarda o preço exato', async () => {
    const product = await createProduct()

    const response = await post(product.id, payload)

    expect(response.statusCode).toBe(201)
    expect(response.json()).toMatchObject({
      ...payload,
      price: '29.9',
      productId: product.id,
      barcodes: [],
    })
    const saved = await prisma.sku.findUniqueOrThrow({ where: { id: response.json().id } })
    expect(saved.price.toFixed(2)).toBe('29.90')
  })

  it('recusa um código repetido no mesmo produto', async () => {
    const product = await createProduct()
    await createSku(product.id, { sku: 'CS-7' })

    const response = await post(product.id, payload)

    expect(response.statusCode).toBe(409)
    expect(response.json()).toEqual(DUPLICATE)
    expect(await prisma.sku.count()).toBe(1)
  })

  it('aceita o mesmo código em outro produto', async () => {
    const other = await createProduct({ name: 'Outro' })
    await createSku(other.id, { sku: 'CS-7' })
    const product = await createProduct()

    expect((await post(product.id, payload)).statusCode).toBe(201)
  })

  it('responde 404 quando o produto não existe', async () => {
    const response = await post(UNKNOWN_ID, payload)
    expect(response.statusCode).toBe(404)
    expect(response.json()).toEqual({ message: 'Produto não encontrado.' })
  })

  it.each([
    { ...payload, sku: '' },
    { ...payload, description: '' },
    { ...payload, price: 0 },
    { ...payload, price: -1 },
    { ...payload, price: '29.90' },
    { sku: 'CS-7', description: '#7' },
  ])('recusa dados inválidos: %j', async (invalid) => {
    const product = await createProduct()
    expect((await post(product.id, invalid)).statusCode).toBe(400)
    expect(await prisma.sku.count()).toBe(0)
  })
})

describe('PUT /skus/:id', () => {
  it('altera só os campos enviados', async () => {
    const product = await createProduct()
    const sku = await createSku(product.id, { barcodes: ['789'] })

    const response = await put(sku.id, { price: 35.5 })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      sku: 'CS-7',
      description: '#7',
      price: '35.5',
      barcodes: [{ barcode: '789' }],
    })
  })

  it('recusa trocar para um código já usado no mesmo produto', async () => {
    const product = await createProduct()
    await createSku(product.id, { sku: 'A' })
    const sku = await createSku(product.id, { sku: 'B' })

    const response = await put(sku.id, { sku: 'A' })

    expect(response.statusCode).toBe(409)
    expect(response.json()).toEqual(DUPLICATE)
    expect((await prisma.sku.findUniqueOrThrow({ where: { id: sku.id } })).sku).toBe('B')
  })

  it('aceita salvar com o próprio código', async () => {
    const product = await createProduct()
    const sku = await createSku(product.id, { sku: 'A' })
    expect((await put(sku.id, { sku: 'A', description: 'nova' })).statusCode).toBe(200)
  })

  it('aceita um código usado em outro produto', async () => {
    const other = await createProduct({ name: 'Outro' })
    await createSku(other.id, { sku: 'A' })
    const product = await createProduct()
    const sku = await createSku(product.id, { sku: 'B' })
    expect((await put(sku.id, { sku: 'A' })).statusCode).toBe(200)
  })

  it('responde 404 para um SKU inexistente', async () => {
    const response = await put(UNKNOWN_ID, { price: 10 })
    expect(response.statusCode).toBe(404)
    expect(response.json()).toEqual(NOT_FOUND)
  })
})

describe('DELETE /skus/:id', () => {
  it('apaga o SKU e seus códigos, e mantém o produto e os outros SKUs', async () => {
    const product = await createProduct()
    const sku = await createSku(product.id, { sku: 'A', barcodes: ['1', '2'] })
    await createSku(product.id, { sku: 'B', barcodes: ['3'] })

    expect((await remove(sku.id)).statusCode).toBe(204)

    expect(await prisma.sku.findMany({ select: { sku: true } })).toEqual([{ sku: 'B' }])
    expect(await prisma.barcode.findMany({ select: { barcode: true } })).toEqual([{ barcode: '3' }])
    expect(await prisma.product.count()).toBe(1)
  })

  it('apaga também o produto quando é o último SKU, sem tocar nos outros produtos', async () => {
    const product = await createProduct()
    const sku = await createSku(product.id, { barcodes: ['1'] })
    const other = await createProduct({ name: 'Outro' })
    await createSku(other.id)

    expect((await remove(sku.id)).statusCode).toBe(204)

    expect(await prisma.product.findMany({ select: { id: true } })).toEqual([{ id: other.id }])
    expect(await prisma.barcode.count()).toBe(0)
  })

  it('responde 404 para um SKU inexistente', async () => {
    const response = await remove(UNKNOWN_ID)
    expect(response.statusCode).toBe(404)
    expect(response.json()).toEqual(NOT_FOUND)
  })
})

describe('espaços em volta do código', () => {
  it('não permitem repetir o código ao criar nem ao editar', async () => {
    const product = await createProduct()
    await createSku(product.id, { sku: 'CS-7' })
    const other = await createSku(product.id, { sku: 'CS-11' })

    const created = await post(product.id, { sku: ' CS-7 ', description: '#7', price: 10 })
    expect(created.statusCode).toBe(409)
    expect(created.json()).toEqual(DUPLICATE)

    const updated = await put(other.id, { sku: 'CS-7 ' })
    expect(updated.statusCode).toBe(409)
  })

  it('código ou descrição só com espaços recebem 400', async () => {
    const product = await createProduct()
    const sku = { sku: 'CS-7', description: '#7', price: 10 }
    expect((await post(product.id, { ...sku, sku: '  ' })).statusCode).toBe(400)
    expect((await post(product.id, { ...sku, description: '  ' })).statusCode).toBe(400)
  })
})

describe('histórico de preço', () => {
  const history = (id: string) =>
    app.inject({ method: 'GET', url: `/skus/${id}/price-history`, headers })

  it('registra cada mudança com os dois preços e quem alterou, da mais recente para a mais antiga', async () => {
    const sku = await createSku((await createProduct()).id, { price: 29.9 })
    await put(sku.id, { price: 35 })
    await put(sku.id, { price: 32.5 })

    const response = await history(sku.id)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject([
      { oldPrice: '35', newPrice: '32.5', changedBy: 'admin' },
      { oldPrice: '29.9', newPrice: '35', changedBy: 'admin' },
    ])
  })

  it('não registra quando o preço continua o mesmo', async () => {
    const sku = await createSku((await createProduct()).id, { price: 29.9 })
    await put(sku.id, { price: 29.9, description: '#8' })
    await put(sku.id, { description: '#9' })
    expect((await history(sku.id)).json()).toEqual([])
  })

  it('não mistura o histórico de SKUs diferentes', async () => {
    const product = await createProduct()
    const changed = await createSku(product.id, { sku: 'A' })
    const other = await createSku(product.id, { sku: 'B' })
    await put(changed.id, { price: 50 })
    expect((await history(other.id)).json()).toEqual([])
  })

  it.each(['SKU', 'produto'])('é apagado junto com o %s', async (target) => {
    const product = await createProduct()
    const sku = await createSku(product.id)
    await put(sku.id, { price: 50 })
    const url = target === 'SKU' ? `/skus/${sku.id}` : `/products/${product.id}`
    expect((await app.inject({ method: 'DELETE', url, headers })).statusCode).toBe(204)
    expect(await prisma.priceChange.count()).toBe(0)
  })
})
