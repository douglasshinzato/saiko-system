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

const list = (skuId: string) =>
  app.inject({ method: 'GET', url: `/barcodes/sku/${skuId}`, headers })
const post = (skuId: string, payload: object) =>
  app.inject({ method: 'POST', url: `/barcodes/sku/${skuId}`, headers, payload })
const remove = (id: string) => app.inject({ method: 'DELETE', url: `/barcodes/${id}`, headers })

describe('GET /barcodes/sku/:skuId', () => {
  it('lista só os códigos do SKU, do mais novo para o mais antigo', async () => {
    const product = await createProduct()
    const sku = await createSku(product.id, { sku: 'A' })
    await createSku(product.id, { sku: 'B', barcodes: ['3'] })
    await prisma.barcode.create({
      data: { skuId: sku.id, barcode: '1', createdAt: new Date('2026-01-01') },
    })
    await prisma.barcode.create({
      data: { skuId: sku.id, barcode: '2', createdAt: new Date('2026-01-02') },
    })

    const response = await list(sku.id)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject([{ barcode: '2' }, { barcode: '1' }])
  })
})

describe('POST /barcodes/sku/:skuId', () => {
  it('adiciona o código ao SKU', async () => {
    const sku = await createSku((await createProduct()).id)

    const response = await post(sku.id, { barcode: '7891234567895' })

    expect(response.statusCode).toBe(201)
    expect(response.json()).toMatchObject({ skuId: sku.id, barcode: '7891234567895' })
    expect(await prisma.barcode.count()).toBe(1)
  })

  it('preserva os zeros à esquerda', async () => {
    const sku = await createSku((await createProduct()).id)
    expect((await post(sku.id, { barcode: '0012345' })).json()).toMatchObject({
      barcode: '0012345',
    })
  })

  it('ignora espaços antes e depois do código', async () => {
    const sku = await createSku((await createProduct()).id)
    expect((await post(sku.id, { barcode: ' 789 ' })).json()).toMatchObject({ barcode: '789' })
  })

  it('recusa um código já cadastrado, mesmo em outro produto', async () => {
    const owner = await createSku((await createProduct()).id, { barcodes: ['789'] })
    const sku = await createSku((await createProduct({ name: 'Outro' })).id)

    const response = await post(sku.id, { barcode: '789' })

    expect(response.statusCode).toBe(409)
    expect(response.json().message).toContain('"789" já está cadastrado')
    expect(await prisma.barcode.findMany({ select: { skuId: true } })).toEqual([
      { skuId: owner.id },
    ])
  })

  it('responde 404 quando o SKU não existe', async () => {
    const response = await post(UNKNOWN_ID, { barcode: '789' })
    expect(response.statusCode).toBe(404)
    expect(response.json()).toEqual({ message: 'SKU não encontrado.' })
  })

  it.each([{ barcode: '' }, { barcode: '   ' }, { barcode: 789 }, {}])(
    'recusa dados inválidos: %j',
    async (invalid) => {
      const sku = await createSku((await createProduct()).id)
      expect((await post(sku.id, invalid)).statusCode).toBe(400)
      expect(await prisma.barcode.count()).toBe(0)
    },
  )
})

describe('DELETE /barcodes/:id', () => {
  it('remove só o código escolhido e libera o número para outro SKU', async () => {
    const product = await createProduct()
    const sku = await createSku(product.id, { sku: 'A', barcodes: ['1', '2'] })
    const other = await createSku(product.id, { sku: 'B' })
    const barcode = await prisma.barcode.findUniqueOrThrow({ where: { barcode: '1' } })

    expect((await remove(barcode.id)).statusCode).toBe(204)

    expect((await list(sku.id)).json()).toMatchObject([{ barcode: '2' }])
    expect((await post(other.id, { barcode: '1' })).statusCode).toBe(201)
  })

  it('responde 404 para um código inexistente', async () => {
    const response = await remove(UNKNOWN_ID)
    expect(response.statusCode).toBe(404)
    expect(response.json()).toEqual({ message: 'Código de barras não encontrado.' })
  })
})
