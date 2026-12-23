import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { DEFAULT_PASSWORD, authHeaders, bearer, createUser } from '../helpers/users.js'

let app: FastifyInstance

beforeAll(async () => {
  app = await buildApp()
})
afterAll(() => app.close())

const login = (payload: object) => app.inject({ method: 'POST', url: '/auth/login', payload })
const me = (headers = {}) => app.inject({ method: 'GET', url: '/auth/me', headers })

describe('POST /auth/login', () => {
  it('entra com a senha certa e devolve um token que funciona', async () => {
    const user = await createUser({ username: 'joao', name: 'João' })

    const response = await login({ username: 'joao', password: DEFAULT_PASSWORD })

    expect(response.statusCode).toBe(200)
    const { token, user: returned } = response.json()
    expect(returned).toEqual({ id: user.id, name: 'João', role: 'COLABORADOR' })
    expect((await me(bearer(token))).statusCode).toBe(200)
  })

  it('emite um token válido por 30 dias, sem o hash da senha', async () => {
    const user = await createUser({ username: 'joao' })

    const { token } = (await login({ username: 'joao', password: DEFAULT_PASSWORD })).json()

    const payload = app.jwt.decode<{ iat: number; exp: number }>(token)!
    expect(payload.exp - payload.iat).toBe(30 * 24 * 60 * 60)
    expect(JSON.stringify(payload)).not.toContain(user.passwordHash)
  })

  it('responde igual para senha errada e usuário inexistente', async () => {
    await createUser({ username: 'joao' })

    const wrongPassword = await login({ username: 'joao', password: 'errada' })
    const unknownUser = await login({ username: 'maria', password: DEFAULT_PASSWORD })

    expect(wrongPassword.statusCode).toBe(401)
    expect(unknownUser.statusCode).toBe(401)
    expect(wrongPassword.json()).toEqual({ message: 'Credenciais inválidas.' })
    expect(unknownUser.json()).toEqual(wrongPassword.json())
  })

  it.each([
    { username: '', password: 'x' },
    { username: 'joao', password: '' },
    { username: 'joao' },
  ])('recusa dados incompletos: %j', async (payload) => {
    expect((await login(payload)).statusCode).toBe(400)
  })
})

describe('GET /auth/me', () => {
  it('devolve os dados atuais do banco, não os do token', async () => {
    const user = await createUser({ username: 'joao', name: 'João' })
    const headers = authHeaders(app, user)
    await prisma.user.update({
      where: { id: user.id },
      data: { name: 'João Silva', role: 'ADMIN' },
    })

    const response = await me(headers)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: user.id, name: 'João Silva', role: 'ADMIN' })
  })
})

describe('PUT /auth/password', () => {
  const changePassword = (headers: object, payload: object) =>
    app.inject({ method: 'PUT', url: '/auth/password', headers: { ...headers }, payload })

  it('troca a senha: a nova passa a valer e a antiga deixa de valer', async () => {
    const user = await createUser({ username: 'joao' })

    const response = await changePassword(authHeaders(app, user), {
      currentPassword: DEFAULT_PASSWORD,
      newPassword: 'nova-senha',
    })

    expect(response.statusCode).toBe(200)
    expect((await login({ username: 'joao', password: 'nova-senha' })).statusCode).toBe(200)
    expect((await login({ username: 'joao', password: DEFAULT_PASSWORD })).statusCode).toBe(401)
  })

  it('encerra as outras sessões e mantém a atual com o novo token', async () => {
    const user = await createUser({ username: 'joao' })
    const oldHeaders = authHeaders(app, user)

    const response = await changePassword(oldHeaders, {
      currentPassword: DEFAULT_PASSWORD,
      newPassword: 'nova-senha',
    })

    expect((await me(oldHeaders)).statusCode).toBe(401)
    expect((await me(bearer(response.json().token))).statusCode).toBe(200)
  })

  it('recusa a senha atual errada sem trocar nada nem encerrar a sessão', async () => {
    const user = await createUser({ username: 'joao' })
    const headers = authHeaders(app, user)

    const response = await changePassword(headers, {
      currentPassword: 'errada',
      newPassword: 'nova-senha',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json()).toEqual({ message: 'Senha atual incorreta.' })
    expect((await me(headers)).statusCode).toBe(200)
    expect((await login({ username: 'joao', password: DEFAULT_PASSWORD })).statusCode).toBe(200)
  })

  it('recusa uma senha nova com menos de 6 caracteres', async () => {
    const user = await createUser({ username: 'joao' })

    const response = await changePassword(authHeaders(app, user), {
      currentPassword: DEFAULT_PASSWORD,
      newPassword: '12345',
    })

    expect(response.statusCode).toBe(400)
    expect((await login({ username: 'joao', password: DEFAULT_PASSWORD })).statusCode).toBe(200)
  })

  it('exige login', async () => {
    const response = await changePassword({}, { currentPassword: 'x', newPassword: 'nova-senha' })
    expect(response.statusCode).toBe(401)
  })
})
