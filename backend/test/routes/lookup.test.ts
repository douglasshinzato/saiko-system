import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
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
  // A consulta é a função principal do colaborador
  headers = authHeaders(app, await createUser({ username: 'joao', role: 'COLABORADOR' }))
})
afterAll(() => app.close())

const lookup = (barcode: string) =>
  app.inject({ method: 'GET', url: `/lookup/${encodeURIComponent(barcode)}`, headers })

describe('GET /lookup/:barcode', () => {
  it('devolve o SKU, o preço e o produto do código', async () => {
    const product = await createProduct()
    const sku = await createSku(product.id, {
      sku: 'CS-7',
      description: '#7',
      price: 29.9,
      debitDiscount: 5,
      pixDiscount: 7.5,
      barcodes: ['789', '790'],
    })
    await createSku(product.id, { sku: 'CS-8', description: '#8', price: 35, barcodes: ['800'] })

    const response = await lookup('790')

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      barcode: '790',
      sku: {
        id: sku.id,
        sku: 'CS-7',
        description: '#7',
        price: '29.9',
        debitDiscount: '5',
        pixDiscount: '7.5',
        cashDiscount: '0',
        product: {
          id: product.id,
          brand: 'Shimano',
          name: 'Chinu Sure',
          category: 'Anzol',
        },
      },
    })
  })

  it('devolve o preço novo logo depois de uma alteração', async () => {
    const sku = await createSku((await createProduct()).id, { price: 29.9, barcodes: ['789'] })
    await lookup('789')
    await prisma.sku.update({ where: { id: sku.id }, data: { price: 31.5 } })
    expect((await lookup('789')).json().sku.price).toBe('31.5')
  })

  it('encontra códigos com letras e símbolos', async () => {
    await createSku((await createProduct()).id, { barcodes: ['AB/12 #3'] })
    expect((await lookup('AB/12 #3')).statusCode).toBe(200)
  })

  it.each(['999', '78', '7890'])(
    'responde 404 para o código %s, que não existe',
    async (barcode) => {
      await createSku((await createProduct()).id, { barcodes: ['789'] })
      const response = await lookup(barcode)
      expect(response.statusCode).toBe(404)
      expect(response.json()).toEqual({ message: 'Código de barras não encontrado.' })
    },
  )
})
