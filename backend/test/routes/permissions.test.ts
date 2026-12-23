import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { authHeaders, bearer, createUser } from '../helpers/users.js'

let app: FastifyInstance

beforeAll(async () => {
  app = await buildApp()
})
afterAll(() => app.close())

const ID = '11111111-1111-4111-8111-111111111111'

// Rotas abertas a qualquer usuário logado
const authenticatedRoutes = [
  ['GET', '/auth/me'],
  ['PUT', '/auth/password'],
  ['GET', '/products'],
  ['GET', `/products/${ID}`],
  ['GET', `/skus/product/${ID}`],
  ['GET', `/skus/${ID}`],
  ['GET', `/barcodes/sku/${ID}`],
  ['GET', '/lookup/789'],
  ['GET', '/label-orders'],
  ['POST', '/label-orders'],
  ['PUT', `/label-orders/${ID}`],
  ['POST', `/label-orders/${ID}/cancel`],
] as const

// Rotas exclusivas de ADMIN
const adminRoutes = [
  ['GET', '/users'],
  ['POST', '/users'],
  ['PUT', `/users/${ID}`],
  ['DELETE', `/users/${ID}`],
  ['GET', '/products/categories'],
  ['POST', '/products'],
  ['PUT', `/products/${ID}`],
  ['DELETE', `/products/${ID}`],
  ['POST', `/skus/product/${ID}`],
  ['GET', `/skus/product/${ID}/suggested-code`],
  ['PUT', `/skus/${ID}`],
  ['GET', `/skus/${ID}/price-history`],
  ['DELETE', `/skus/${ID}`],
  ['POST', `/barcodes/sku/${ID}`],
  ['DELETE', `/barcodes/${ID}`],
  ['POST', `/label-orders/${ID}/complete`],
  ['POST', `/label-orders/${ID}/print`],
] as const

describe('sem login', () => {
  it.each([...authenticatedRoutes, ...adminRoutes])('%s %s responde 401', async (method, url) => {
    const response = await app.inject({ method, url })
    expect(response.statusCode).toBe(401)
    expect(response.json()).toEqual({ message: 'Token inválido ou ausente.' })
  })
})

describe('colaborador', () => {
  it.each(adminRoutes)('%s %s responde 403', async (method, url) => {
    const user = await createUser({ username: 'joao' })
    const response = await app.inject({ method, url, headers: authHeaders(app, user) })
    expect(response.statusCode).toBe(403)
    expect(response.json()).toEqual({ message: 'Acesso restrito a administradores.' })
  })

  it('consulta os produtos', async () => {
    const user = await createUser({ username: 'joao' })
    const response = await app.inject({
      method: 'GET',
      url: '/products',
      headers: authHeaders(app, user),
    })
    expect(response.statusCode).toBe(200)
  })
})

describe('sessão', () => {
  const listUsers = (headers: object) =>
    app.inject({ method: 'GET', url: '/users', headers: { ...headers } })

  it('administrador acessa as rotas de administrador', async () => {
    const admin = await createUser({ username: 'admin', role: 'ADMIN' })
    expect((await listUsers(authHeaders(app, admin))).statusCode).toBe(200)
  })

  it('administrador rebaixado perde o acesso na hora', async () => {
    const admin = await createUser({ username: 'admin', role: 'ADMIN' })
    const headers = authHeaders(app, admin)
    await prisma.user.update({ where: { id: admin.id }, data: { role: 'COLABORADOR' } })
    expect((await listUsers(headers)).statusCode).toBe(403)
  })

  it('conta excluída perde o acesso na hora', async () => {
    const admin = await createUser({ username: 'admin', role: 'ADMIN' })
    const headers = authHeaders(app, admin)
    await prisma.user.delete({ where: { id: admin.id } })
    expect((await listUsers(headers)).statusCode).toBe(401)
  })

  it('recusa um token adulterado', async () => {
    const user = await createUser({ username: 'joao' })
    const [header, payload, signature] = authHeaders(app, user).authorization.slice(7).split('.')
    const forged = Buffer.from(
      JSON.stringify({
        ...JSON.parse(Buffer.from(payload!, 'base64url').toString()),
        role: 'ADMIN',
      }),
    ).toString('base64url')
    expect((await listUsers(bearer(`${header}.${forged}.${signature}`))).statusCode).toBe(401)
  })

  it('recusa um token vencido', async () => {
    const admin = await createUser({ username: 'admin', role: 'ADMIN' })
    const { iat, exp, ...payload } = app.jwt.decode<Record<string, unknown>>(
      authHeaders(app, admin).authorization.slice(7),
    )!
    const expired = app.jwt.sign({ ...payload, exp: Math.floor(Date.now() / 1000) - 60 } as never)
    expect((await listUsers(bearer(expired))).statusCode).toBe(401)
  })
})
