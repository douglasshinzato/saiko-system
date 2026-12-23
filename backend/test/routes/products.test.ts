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

const NOT_FOUND = { message: 'Produto não encontrado.' }
const payload = { brand: 'Shimano', name: 'Chinu Sure', category: 'Anzol' }

const get = (url: string) => app.inject({ method: 'GET', url, headers })
const post = (body: object) =>
  app.inject({ method: 'POST', url: '/products', headers, payload: body })
const put = (id: string, body: object) =>
  app.inject({ method: 'PUT', url: `/products/${id}`, headers, payload: body })
const remove = (id: string) => app.inject({ method: 'DELETE', url: `/products/${id}`, headers })

describe('GET /products', () => {
  it('lista os produtos por marca, com SKUs e códigos de barras', async () => {
    const shimano = await createProduct({ brand: 'Shimano' })
    await createProduct({ brand: 'Daiwa' })
    await createSku(shimano.id, { sku: 'CS-7', barcodes: ['789'] })

    const response = await get('/products')

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject([
      { brand: 'Daiwa', skus: [] },
      { brand: 'Shimano', skus: [{ sku: 'CS-7', barcodes: [{ barcode: '789' }] }] },
    ])
  })
})

describe('GET /products/:id', () => {
  it('devolve o produto com seus SKUs', async () => {
    const product = await createProduct()
    await createSku(product.id, { sku: 'CS-7' })

    const response = await get(`/products/${product.id}`)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({ ...payload, id: product.id, skus: [{ sku: 'CS-7' }] })
  })

  it('responde 404 para um produto inexistente', async () => {
    const response = await get(`/products/${UNKNOWN_ID}`)
    expect(response.statusCode).toBe(404)
    expect(response.json()).toEqual(NOT_FOUND)
  })

  it('recusa um id em formato inválido', async () => {
    expect((await get('/products/abc')).statusCode).toBe(400)
  })
})

describe('POST /products', () => {
  it('cria o produto', async () => {
    const response = await post(payload)

    expect(response.statusCode).toBe(201)
    expect(await prisma.product.findUnique({ where: { id: response.json().id } })).toMatchObject(
      payload,
    )
  })

  it.each([
    { ...payload, brand: '' },
    { ...payload, name: '' },
    { ...payload, category: '' },
    { brand: 'Shimano', name: 'Chinu Sure' },
  ])('recusa dados inválidos: %j', async (invalid) => {
    expect((await post(invalid)).statusCode).toBe(400)
    expect(await prisma.product.count()).toBe(0)
  })
})

describe('PUT /products/:id', () => {
  it('altera só os campos enviados', async () => {
    const product = await createProduct()

    const response = await put(product.id, { name: 'Novo nome' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({ ...payload, id: product.id, name: 'Novo nome' })
  })

  it('responde 404 para um produto inexistente', async () => {
    const response = await put(UNKNOWN_ID, { name: 'Novo nome' })
    expect(response.statusCode).toBe(404)
    expect(response.json()).toEqual(NOT_FOUND)
  })
})

describe('DELETE /products/:id', () => {
  it('apaga um produto sem SKUs', async () => {
    const product = await createProduct()
    expect((await remove(product.id)).statusCode).toBe(204)
    expect(await prisma.product.count()).toBe(0)
  })

  it('apaga o produto com seus SKUs e códigos, sem tocar nos outros produtos', async () => {
    const product = await createProduct()
    await createSku(product.id, { sku: 'A', barcodes: ['1', '2'] })
    await createSku(product.id, { sku: 'B', barcodes: ['3'] })
    const other = await createProduct({ name: 'Outro' })
    await createSku(other.id, { sku: 'C', barcodes: ['4'] })

    expect((await remove(product.id)).statusCode).toBe(204)

    expect(await prisma.product.findMany({ select: { id: true } })).toEqual([{ id: other.id }])
    expect(await prisma.sku.findMany({ select: { sku: true } })).toEqual([{ sku: 'C' }])
    expect(await prisma.barcode.findMany({ select: { barcode: true } })).toEqual([{ barcode: '4' }])
  })

  it('responde 404 para um produto inexistente', async () => {
    const response = await remove(UNKNOWN_ID)
    expect(response.statusCode).toBe(404)
    expect(response.json()).toEqual(NOT_FOUND)
  })
})

describe('espaços em volta dos campos', () => {
  it('são removidos ao criar e ao editar', async () => {
    const created = await post({ brand: ' Shimano ', name: ' Chinu Sure ', category: ' Anzol ' })
    expect(created.json()).toMatchObject(payload)

    const updated = await put(created.json().id, { name: ' Chinu Kai ' })
    expect(updated.json()).toMatchObject({ ...payload, name: 'Chinu Kai' })
  })

  it('campo só com espaços recebe 400', async () => {
    const response = await post({ ...payload, name: '   ' })
    expect(response.statusCode).toBe(400)
    expect(await prisma.product.count()).toBe(0)
  })
})
