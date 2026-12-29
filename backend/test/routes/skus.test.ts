import { readFileSync } from 'node:fs'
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

const duplicate = (sku: string) => ({
  message: `O código "${sku}" já está em uso no SKU Chinu Sure #7.`,
})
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
    expect(response.json()).toEqual(duplicate('CS-7'))
    expect(await prisma.sku.count()).toBe(1)
  })

  it.each(['CS-7', 'cs-7'])('recusa "%s", já usado em outro produto', async (code) => {
    await createSku((await createProduct()).id, { sku: 'CS-7' })
    const product = await createProduct({ name: 'Outro' })

    const response = await post(product.id, { ...payload, sku: code })

    expect(response.statusCode).toBe(409)
    expect(response.json()).toEqual(duplicate('CS-7'))
  })

  it.each([
    ['A_1', 'AB1'],
    ['50%', '500'],
    ['A\\1', 'A1'],
  ])('"%s" não é confundido com "%s", mas é recusado se repetido', async (code, other) => {
    const product = await createProduct()
    await createSku(product.id, { sku: other })
    expect((await post(product.id, { ...payload, sku: code })).statusCode).toBe(201)
    expect((await post(product.id, { ...payload, sku: code.toLowerCase() })).statusCode).toBe(409)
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
    { ...payload, price: 0.001 },
    { ...payload, price: 1_000_000 },
    { ...payload, price: 7_891_234_567_890 },
    { sku: 'CS-7', description: '#7' },
  ])('recusa dados inválidos: %j', async (invalid) => {
    const product = await createProduct()
    expect((await post(product.id, invalid)).statusCode).toBe(400)
    expect(await prisma.sku.count()).toBe(0)
  })
})

describe('PUT /skus/:id', () => {
  it('aceita o preço máximo e recusa um acima dele', async () => {
    const sku = await createSku((await createProduct()).id)
    expect((await put(sku.id, { price: 999_999.99 })).statusCode).toBe(200)
    expect((await put(sku.id, { price: 1_000_000 })).statusCode).toBe(400)
  })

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
    expect(response.json()).toEqual(duplicate('A'))
    expect((await prisma.sku.findUniqueOrThrow({ where: { id: sku.id } })).sku).toBe('B')
  })

  it('recusa trocar para um código de outro produto, mesmo com outras maiúsculas', async () => {
    await createSku((await createProduct()).id, { sku: 'A' })
    const sku = await createSku((await createProduct({ name: 'Outro' })).id, { sku: 'B' })
    expect((await put(sku.id, { sku: 'a' })).statusCode).toBe(409)
  })

  it('aceita mudar só as maiúsculas do próprio código', async () => {
    const sku = await createSku((await createProduct()).id, { sku: 'cs-7' })
    expect((await put(sku.id, { sku: 'CS-7' })).statusCode).toBe(200)
  })

  it('SKUs repetidos anteriores à regra continuam editáveis', async () => {
    await createSku((await createProduct()).id, { sku: 'A' })
    const sku = await createSku((await createProduct({ name: 'Outro' })).id, { sku: 'A' })
    expect((await put(sku.id, { sku: 'A', price: 50 })).statusCode).toBe(200)
  })

  it('aceita salvar com o próprio código', async () => {
    const product = await createProduct()
    const sku = await createSku(product.id, { sku: 'A' })
    expect((await put(sku.id, { sku: 'A', description: 'nova' })).statusCode).toBe(200)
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
    expect(created.json()).toEqual(duplicate('CS-7'))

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

describe('código automático', () => {
  const suggest = (productId: string, description: string) =>
    app.inject({
      method: 'GET',
      url: `/skus/product/${productId}/suggested-code`,
      query: { description },
      headers,
    })

  it.each([
    ['Marine', 'Chinu Sem Farpa', '#11', 'MAR-CSF-11'],
    ['Marine', 'Chinu Sure', '#7', 'MAR-CS-7'],
    ['Água Viva', 'Náilon', 'P ao GG', 'AGU-NAI-P-AO-GG'],
    ['JB', 'Linha 4x', '0,25 mm', 'JB-L4-0-25-MM'],
    ['Marine', 'Chinu Sure', '#', 'MAR-CS'],
    ['!', '?', '#', 'SKU'],
  ])('%s, %s, %s → %s', async (brand, name, description, code) => {
    const product = await createProduct({ brand, name })
    const response = await suggest(product.id, description)
    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ sku: code })
  })

  it('ganha um número quando já existe, mesmo em outro produto e com outras maiúsculas', async () => {
    const other = await createProduct({ brand: 'Marine', name: 'Chinu Slim' })
    const product = await createProduct({ brand: 'Marine', name: 'Chinu Sure' })
    await createSku(other.id, { sku: 'mar-cs-7' })
    expect((await suggest(product.id, '#7')).json()).toEqual({ sku: 'MAR-CS-7-2' })

    await createSku(product.id, { sku: 'MAR-CS-7-2' })
    expect((await suggest(product.id, '#7')).json()).toEqual({ sku: 'MAR-CS-7-3' })
  })

  it('não se confunde com códigos que só começam igual', async () => {
    const product = await createProduct({ brand: 'Marine', name: 'Chinu Sure' })
    await createSku(product.id, { sku: 'MAR-CS-11' })
    expect((await suggest(product.id, '#1')).json()).toEqual({ sku: 'MAR-CS-1' })
  })

  it('exige a descrição e um produto existente', async () => {
    const product = await createProduct()
    expect((await suggest(product.id, ' ')).statusCode).toBe(400)
    expect((await suggest(UNKNOWN_ID, '#7')).statusCode).toBe(404)
  })

  it('o cadastro sem código usa o automático', async () => {
    const product = await createProduct({ brand: 'Marine', name: 'Chinu Sure' })
    const create = () => post(product.id, { description: '#7', price: 10 })
    expect((await create()).json().sku).toBe('MAR-CS-7')
    expect((await create()).json().sku).toBe('MAR-CS-7-2')
  })

  it('não muda quando o produto é renomeado', async () => {
    const product = await createProduct({ brand: 'Marine', name: 'Chinu Sure' })
    const { id } = (await post(product.id, { description: '#7', price: 10 })).json()
    const renamed = await app.inject({
      method: 'PUT',
      url: `/products/${product.id}`,
      headers,
      payload: { name: 'Outro Nome' },
    })
    expect(renamed.statusCode).toBe(200)
    expect((await get(`/skus/${id}`)).json().sku).toBe('MAR-CS-7')
  })
})

describe('descontos por forma de pagamento', () => {
  const discounts = { debitDiscount: 5, pixDiscount: 7.5, cashDiscount: 10.25 }
  const saved = { debitDiscount: '5', pixDiscount: '7.5', cashDiscount: '10.25' }
  const none = { debitDiscount: '0', pixDiscount: '0', cashDiscount: '0' }
  const payload = { description: '#7', price: 29.9 }

  it('são gravados no cadastro e devolvidos na consulta', async () => {
    const product = await createProduct()
    const created = await post(product.id, { ...payload, ...discounts })
    expect(created.statusCode).toBe(201)
    expect((await get(`/skus/${created.json().id}`)).json()).toMatchObject(saved)
  })

  it('sem informar, ficam em 0', async () => {
    expect((await post((await createProduct()).id, payload)).json()).toMatchObject(none)
  })

  it('a edição muda só os enviados, e só naquele SKU', async () => {
    const product = await createProduct()
    const sku = await createSku(product.id, { sku: 'A', ...discounts })
    const other = await createSku(product.id, { sku: 'B', ...discounts })
    expect((await put(sku.id, { price: 35 })).json()).toMatchObject(saved)
    expect((await put(sku.id, { pixDiscount: 0 })).json()).toMatchObject({
      ...saved,
      pixDiscount: '0',
    })
    expect((await get(`/skus/${other.id}`)).json()).toMatchObject(saved)
  })

  it.each([-1, 100, '5'])('recusa o desconto %j', async (pixDiscount) => {
    const product = await createProduct()
    expect((await post(product.id, { ...payload, pixDiscount })).statusCode).toBe(400)
    expect(await prisma.sku.count()).toBe(0)
  })

  it('a migration copia os do produto para todos os seus SKUs', async () => {
    const product = await createProduct(discounts)
    const other = await createProduct({ name: 'Outro' })
    const skus = [
      await createSku(product.id, { sku: 'A' }),
      await createSku(product.id, { sku: 'B' }),
      await createSku(other.id, { sku: 'C' }),
    ]
    const migration = '../../prisma/migrations/20261229174500_sku_discounts/migration.sql'
    const sql = readFileSync(new URL(migration, import.meta.url), 'utf8')
    await prisma.$executeRawUnsafe(sql.slice(sql.indexOf('UPDATE'))) // as colunas já existem

    const read = async (id: string) => (await get(`/skus/${id}`)).json()
    expect(await read(skus[0]!.id)).toMatchObject(saved)
    expect(await read(skus[1]!.id)).toMatchObject(saved)
    expect(await read(skus[2]!.id)).toMatchObject(none)
  })
})
