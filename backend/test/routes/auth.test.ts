import type { FastifyInstance } from 'fastify'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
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

describe('limite de senhas erradas', () => {
  const fail = (username: string) => login({ username, password: 'errada' })
  const failFiveTimes = async (username: string) => {
    for (let i = 0; i < 5; i++) expect((await fail(username)).statusCode).toBe(401)
  }
  afterEach(() => vi.useRealTimers())

  it('bloqueia o usuário por 15 minutos, até para a senha certa, sem afetar os outros', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    await createUser({ username: 'ana' })
    await createUser({ username: 'bia' })
    await failFiveTimes('ana')

    const right = { username: 'ana', password: DEFAULT_PASSWORD }
    const blocked = await login(right)
    expect(blocked.statusCode).toBe(429)
    expect(blocked.json().message).toMatch(/15 minutos/)
    expect((await login({ ...right, username: 'bia' })).statusCode).toBe(200)

    vi.advanceTimersByTime(14 * 60_000)
    expect((await login(right)).statusCode).toBe(429)
    vi.advanceTimersByTime(60_000)
    expect((await login(right)).statusCode).toBe(200)
  })

  it('entrar com a senha certa zera a contagem', async () => {
    await createUser({ username: 'caio' })
    for (let i = 0; i < 4; i++) await fail('caio')
    expect((await login({ username: 'caio', password: DEFAULT_PASSWORD })).statusCode).toBe(200)
    await failFiveTimes('caio')
  })

  it('vale também para um usuário inexistente, para não revelar quais existem', async () => {
    await failFiveTimes('ninguem')
    expect((await fail('ninguem')).statusCode).toBe(429)
  })

  it('tentativas simultâneas não passam do limite', async () => {
    await createUser({ username: 'davi' })
    const codes = (await Promise.all(Array.from({ length: 12 }, () => fail('davi')))).map(
      (response) => response.statusCode,
    )
    expect(codes.filter((code) => code === 401)).toHaveLength(5)
    expect(codes.filter((code) => code === 429)).toHaveLength(7)
  })

  it('redefinir a senha pelo administrador libera o usuário', async () => {
    const admin = await createUser({ username: 'chefe', role: 'ADMIN' })
    const user = await createUser({ username: 'elis' })
    await failFiveTimes('elis')
    const reset = await app.inject({
      method: 'PUT',
      url: `/users/${user.id}`,
      headers: authHeaders(app, admin),
      payload: { password: 'nova-senha' },
    })
    expect(reset.statusCode).toBe(200)
    expect((await login({ username: 'elis', password: 'nova-senha' })).statusCode).toBe(200)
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
