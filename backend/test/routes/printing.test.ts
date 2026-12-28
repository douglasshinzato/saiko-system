import { type ChildProcess, spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { type AddressInfo, createServer, type Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { FastifyInstance } from 'fastify'
import type { User } from '@prisma/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { UNKNOWN_ID, createProduct, createSku } from '../helpers/catalog.js'
import { authHeaders, bearer, createUser } from '../helpers/users.js'

const TOKEN = 'chave-da-loja'
let app: FastifyInstance
let admin: User
let apiUrl: string

beforeAll(async () => {
  process.env.PRINT_AGENT_TOKEN = TOKEN
  app = await buildApp({ forceCloseConnections: true })
  apiUrl = await app.listen({ port: 0, host: '127.0.0.1' })
})
beforeEach(async () => {
  admin = await createUser({ username: 'admin', role: 'ADMIN' })
})
afterAll(async () => {
  delete process.env.PRINT_AGENT_TOKEN
  await app.close()
})

const createOrder = (data: object = {}) =>
  prisma.labelOrder.create({
    data: { productName: 'Deep Thunder', price: 105.6, quantity: 4, requestedBy: 'João', ...data },
  })
const print = (id: string, labelName = 'DEEP THUNDER') =>
  app.inject({
    method: 'POST',
    url: `/label-orders/${id}/print`,
    headers: authHeaders(app, admin),
    payload: { labelName },
  })
const nextJob = (token = TOKEN) =>
  app.inject({ method: 'GET', url: '/print-agent/jobs/next', headers: bearer(token) })
const sendResult = (id: string, error: string | null) =>
  app.inject({
    method: 'POST',
    url: `/print-agent/jobs/${id}/result`,
    headers: bearer(TOKEN),
    payload: { error },
  })

describe('POST /label-orders/:id/print', () => {
  it('envia fileiras completas, com o nome da etiqueta e os três preços', async () => {
    const order = await createOrder()
    const response = print(order.id, 'DEEP T.')
    const job = (await nextJob()).json<{ id: string; tspl: string }>()
    await sendResult(job.id, null)
    expect((await response).statusCode).toBe(204)

    expect(job.tspl).toContain('SIZE 104 mm,23 mm\r\nGAP 3 mm,0 mm\r\n')
    for (const text of ['DEEP T.', '132,00', '112,20', '105,60', 'saiko pesca']) {
      expect(job.tspl.split(`"${text}"`)).toHaveLength(4) // uma vez em cada etiqueta
    }
    expect(job.tspl).toMatch(/PRINT 2,1\r\n$/)
    // O nome vale só para a impressão, e o pedido continua pendente
    expect(await prisma.labelOrder.findUnique({ where: { id: order.id } })).toMatchObject({
      productName: 'Deep Thunder',
      status: 'PENDING',
      printedAt: expect.any(Date),
    })
  })

  it.each([0.01, 105.6, 800, 9_999.99, 99_999.99, 999_999.99])(
    'o preço de R$ %d cabe na etiqueta, sem sobreposição',
    async (price) => {
      const order = await createOrder({ price, newPrice: price })
      const response = print(order.id, 'W'.repeat(20))
      const job = (await nextJob()).json<{ id: string; tspl: string }>()
      await sendResult(job.id, null)
      await response

      const width: Record<string, number> = { 1: 8, 2: 12, 3: 16 }
      const height: Record<string, number> = { 1: 12, 2: 20, 3: 24 }
      const boxes = [...job.tspl.matchAll(/TEXT (\d+),(\d+),"(\d)",0,1,1,"(.*)"/g)].map(
        ([, x, y, font, text]) => ({
          left: Number(x),
          right: Number(x) + text!.length * width[font!]!,
          top: Number(y),
          bottom: Number(y) + height[font!]!,
        }),
      )
      expect(boxes).toHaveLength(33)
      for (const [i, a] of boxes.entries()) {
        const labelLeft = 8 + Math.floor((a.left - 8) / 272) * 272
        expect(a.right).toBeLessThanOrEqual(labelLeft + 272 - 8)
        expect(a.bottom).toBeLessThanOrEqual(184)
        for (const b of boxes.slice(i + 1)) {
          const overlap =
            a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
          expect(overlap).toBe(false)
        }
      }
    },
  )

  it('usa o preço reajustado', async () => {
    const order = await createOrder({ price: 100, newPrice: 120 })
    const response = print(order.id)
    const job = (await nextJob()).json<{ id: string; tspl: string }>()
    await sendResult(job.id, null)
    await response
    expect(job.tspl).toContain('"150,00"')
    expect(job.tspl).toContain('"120,00"')
  })

  it('repassa o erro da impressora', async () => {
    const order = await createOrder()
    const response = print(order.id)
    const job = (await nextJob()).json<{ id: string }>()
    await sendResult(job.id, 'Impressora desligada.')
    expect((await response).statusCode).toBe(502)
    expect((await response).json()).toEqual({ message: 'Impressora desligada.' })
    expect((await prisma.labelOrder.findUnique({ where: { id: order.id } }))?.printedAt).toBeNull()
  })

  it.each(['depois', 'durante'])(
    'editar o pedido (%s da impressão) não o deixa como impresso',
    async (when) => {
      const order = await createOrder({ userId: admin.id })
      const edit = () =>
        app.inject({
          method: 'PUT',
          url: `/label-orders/${order.id}`,
          headers: authHeaders(app, admin),
          payload: { productName: 'Outro', price: 50, needsPriceUpdate: false, quantity: 4 },
        })
      const response = print(order.id)
      const job = (await nextJob()).json<{ id: string }>()
      if (when === 'durante') expect((await edit()).statusCode).toBe(200)
      await sendResult(job.id, null)
      expect((await response).statusCode).toBe(204)
      if (when === 'depois') expect((await edit()).statusCode).toBe(200)

      const saved = await prisma.labelOrder.findUnique({ where: { id: order.id } })
      expect(saved).toMatchObject({ productName: 'Outro', printedAt: null })
    },
  )

  it('sem o programa da loja conectado, avisa e não guarda a impressão para depois', async () => {
    const order = await createOrder()
    const response = await print(order.id)
    expect(response.statusCode).toBe(503)

    const next = print(order.id, 'OUTRO')
    const job = (await nextJob()).json<{ id: string; tspl: string }>()
    await sendResult(job.id, null)
    await next
    expect(job.tspl).toContain('"OUTRO"')
  })

  it.each(['', 'A'.repeat(21), 'AÇO', 'VARA 5"', 'A\\B', 'A\r\nCLS'])(
    'recusa o nome %j',
    async (labelName) => {
      const order = await createOrder()
      expect((await print(order.id, labelName)).statusCode).toBe(400)
    },
  )

  it('recusa pedido inexistente, encerrado ou com preço que mudou no catálogo', async () => {
    expect((await print(UNKNOWN_ID)).statusCode).toBe(404)

    const closed = await createOrder({ status: 'CANCELLED', closedAt: new Date() })
    expect((await print(closed.id)).statusCode).toBe(409)

    const sku = await createSku((await createProduct()).id, { price: 200 })
    const outdated = await createOrder({ skuId: sku.id })
    expect((await print(outdated.id)).json().message).toMatch(/O preço do produto mudou/)
  })
})

describe('chave do programa da loja', () => {
  it.each(['errada', ''])('recusa a chave "%s"', async (token) => {
    expect((await nextJob(token)).statusCode).toBe(401)
  })

  it('sem chave configurada, recusa qualquer uma', async () => {
    delete process.env.PRINT_AGENT_TOKEN
    try {
      expect((await nextJob('undefined')).statusCode).toBe(401)
      expect((await nextJob('')).statusCode).toBe(401)
    } finally {
      process.env.PRINT_AGENT_TOKEN = TOKEN
    }
  })
})

// O programa de verdade, contra a API de verdade e uma impressora simulada
describe('programa da loja', () => {
  let agent: ChildProcess | undefined
  let printer: Server
  let received: string[]

  beforeEach(async () => {
    received = []
    printer = createServer((socket) => {
      let data = ''
      socket.on('data', (chunk) => (data += chunk.toString('latin1')))
      socket.on('end', () => received.push(data))
    })
    await new Promise<void>((resolve) => printer.listen(0, '127.0.0.1', resolve))
  })
  afterEach(() => {
    agent?.kill()
    printer.close()
  })

  const start = (args: string[] = [], env: NodeJS.ProcessEnv = {}) => {
    const child = spawn(process.execPath, ['print-agent/agent.mts', ...args], {
      env: {
        ...process.env,
        API_URL: `${apiUrl}/`,
        PRINT_AGENT_TOKEN: TOKEN,
        PRINTER_HOST: '127.0.0.1',
        PRINTER_PORT: String((printer.address() as AddressInfo).port),
        ...env,
      },
    })
    agent = child
    return child
  }

  it('leva as etiquetas à impressora, uma impressão depois da outra', async () => {
    start()
    const order = await createOrder()
    expect((await print(order.id, 'PRIMEIRA')).statusCode).toBe(204)
    expect((await print(order.id, 'SEGUNDA')).statusCode).toBe(204)
    await expect.poll(() => received.length).toBe(2)
    expect(received[0]).toContain('"PRIMEIRA"')
    expect(received[1]).toContain('"SEGUNDA"')
  })

  it('avisa quando a impressora está desligada', async () => {
    start()
    await new Promise((resolve) => printer.close(resolve))
    const order = await createOrder()
    const response = await print(order.id)
    expect(response.statusCode).toBe(502)
    expect(response.json().message).toContain('ECONNREFUSED')
  })

  // O print-usb.ps1 de verdade é testado no CI, em um Windows (test/print-usb.ps1)
  it.skipIf(process.platform === 'win32').each([
    [0, 204, undefined],
    [2, 502, /"Gprinter" não está instalada; há: Outra impressora/],
    [3, 502, /não confirmou; veja se está ligada/],
    [1, 502, /erro do Windows/],
  ])('por USB, traduz a saída %d do PowerShell', async (exitCode, status, message) => {
    const folder = await mkdtemp(join(tmpdir(), 'saiko-'))
    try {
      const powershell = `#!/bin/sh\ncat > "${folder}/tspl"\nprintf 'Outra impressora'\nexit ${exitCode}\n`
      await writeFile(join(folder, 'powershell.exe'), powershell, { mode: 0o755 })
      start([], {
        PRINTER_HOST: '',
        PRINTER_NAME: 'Gprinter',
        PATH: `${folder}:${process.env.PATH}`,
      })
      const order = await createOrder()
      const response = await print(order.id)
      expect(response.statusCode).toBe(status)
      if (message) expect(response.json().message).toMatch(message)
      expect(await readFile(join(folder, 'tspl'), 'utf8')).toMatch(/^SIZE [^]*PRINT 2,1\r\n$/)
    } finally {
      await rm(folder, { recursive: true })
    }
  })

  it('--teste imprime uma fileira sem depender da API', async () => {
    const child = start(['--teste'])
    const code = await new Promise((resolve) => child.on('exit', resolve))
    expect(code).toBe(0)
    await expect.poll(() => received.length).toBe(1)
    expect(received[0]).toContain('"TESTE 3"')
  })
})
