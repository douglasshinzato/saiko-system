import type { User } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { UNKNOWN_ID } from '../helpers/catalog.js'
import { DEFAULT_PASSWORD, authHeaders, createUser } from '../helpers/users.js'

let app: FastifyInstance
let admin: User
let headers: { authorization: string }

beforeAll(async () => {
  app = await buildApp()
})
beforeEach(async () => {
  admin = await createUser({ username: 'admin', role: 'ADMIN' })
  headers = authHeaders(app, admin)
})
afterAll(() => app.close())

const NOT_FOUND = { message: 'Usuário não encontrado.' }
const USERNAME_TAKEN = { message: 'Username já está em uso.' }
const payload = { name: 'João', username: 'joao', password: 'senha123' }

const list = () => app.inject({ method: 'GET', url: '/users', headers })
const post = (body: object) => app.inject({ method: 'POST', url: '/users', headers, payload: body })
const put = (id: string, body: object) =>
  app.inject({ method: 'PUT', url: `/users/${id}`, headers, payload: body })
const remove = (id: string) => app.inject({ method: 'DELETE', url: `/users/${id}`, headers })
const login = async (username: string, password: string) =>
  (await app.inject({ method: 'POST', url: '/auth/login', payload: { username, password } }))
    .statusCode
const find = (id: string) => prisma.user.findUniqueOrThrow({ where: { id } })

describe('GET /users', () => {
  it('lista as contas por ordem de criação, sem o hash da senha', async () => {
    await createUser({ username: 'joao', name: 'João' })

    const response = await list()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject([
      { username: 'admin', isInitial: true },
      { username: 'joao', isInitial: false },
    ])
    for (const user of response.json()) {
      expect(Object.keys(user).sort()).toEqual([
        'createdAt',
        'id',
        'isInitial',
        'name',
        'role',
        'username',
      ])
    }
  })
})

describe('POST /users', () => {
  it('cria a conta como colaborador por padrão, e ela consegue entrar', async () => {
    const response = await post(payload)

    expect(response.statusCode).toBe(201)
    expect(response.json()).toMatchObject({ name: 'João', username: 'joao', role: 'COLABORADOR' })
    expect(await login('joao', 'senha123')).toBe(200)
  })

  it('guarda só o hash da senha e não a devolve na resposta', async () => {
    const response = await post(payload)

    const { passwordHash } = await find(response.json().id)
    expect(passwordHash).not.toContain('senha123')
    expect(response.body).not.toContain('senha123')
    expect(response.body).not.toContain(passwordHash)
  })

  it('cria um administrador quando o papel é informado', async () => {
    expect((await post({ ...payload, role: 'ADMIN' })).json().role).toBe('ADMIN')
  })

  it('remove os espaços em volta do nome e do username', async () => {
    const response = await post({ ...payload, name: ' João ', username: ' joao ' })
    expect(response.json()).toMatchObject({ name: 'João', username: 'joao' })
  })

  it('recusa um username já usado', async () => {
    await createUser({ username: 'joao' })

    const response = await post(payload)

    expect(response.statusCode).toBe(409)
    expect(response.json()).toEqual(USERNAME_TAKEN)
    expect(await prisma.user.count()).toBe(2)
  })

  it.each([
    { ...payload, name: '   ' },
    { ...payload, username: 'jo' },
    { ...payload, password: '12345' },
    { ...payload, role: 'GERENTE' },
    { name: 'João', username: 'joao' },
  ])('recusa dados inválidos: %j', async (invalid) => {
    expect((await post(invalid)).statusCode).toBe(400)
    expect(await prisma.user.count()).toBe(1)
  })
})

describe('PUT /users/:id', () => {
  it('editar só o nome mantém o papel, o username e a senha', async () => {
    const other = await createUser({ username: 'maria', role: 'ADMIN' })

    const response = await put(other.id, { name: 'Maria Silva' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).not.toHaveProperty('passwordHash')
    expect(await find(other.id)).toEqual({ ...other, name: 'Maria Silva' })
  })

  it('muda o papel de outra conta', async () => {
    const user = await createUser({ username: 'joao' })
    expect((await put(user.id, { role: 'ADMIN' })).json().role).toBe('ADMIN')
  })

  it('redefine a senha de outra conta e encerra as sessões dela', async () => {
    const user = await createUser({ username: 'joao' })
    const userHeaders = authHeaders(app, user)

    expect((await put(user.id, { password: 'nova-senha' })).statusCode).toBe(200)

    expect(await login('joao', 'nova-senha')).toBe(200)
    expect(await login('joao', DEFAULT_PASSWORD)).toBe(401)
    const me = await app.inject({ method: 'GET', url: '/auth/me', headers: userHeaders })
    expect(me.statusCode).toBe(401)
  })

  it('recusa um username já usado por outra conta', async () => {
    const user = await createUser({ username: 'joao' })

    const response = await put(user.id, { username: 'admin' })

    expect(response.statusCode).toBe(409)
    expect(response.json()).toEqual(USERNAME_TAKEN)
    expect((await find(user.id)).username).toBe('joao')
  })

  it('aceita salvar com o próprio username', async () => {
    const user = await createUser({ username: 'joao' })
    expect((await put(user.id, { username: 'joao', name: 'João' })).statusCode).toBe(200)
  })

  it('recusa uma senha com menos de 6 caracteres', async () => {
    const user = await createUser({ username: 'joao' })
    expect((await put(user.id, { password: '12345' })).statusCode).toBe(400)
    expect(await login('joao', DEFAULT_PASSWORD)).toBe(200)
  })

  it('responde 404 para uma conta inexistente', async () => {
    const response = await put(UNKNOWN_ID, { name: 'João' })
    expect(response.statusCode).toBe(404)
    expect(response.json()).toEqual(NOT_FOUND)
  })

  describe('na própria conta', () => {
    it('muda o nome e o username, mesmo enviando o papel atual', async () => {
      const response = await put(admin.id, { name: 'Chefe', username: 'chefe', role: 'ADMIN' })
      expect(response.statusCode).toBe(200)
      expect(response.json()).toMatchObject({ name: 'Chefe', username: 'chefe', role: 'ADMIN' })
    })

    it.each([{ role: 'COLABORADOR' }, { password: 'nova-senha' }])('recusa %j', async (body) => {
      expect((await put(admin.id, body)).statusCode).toBe(409)
      expect(await find(admin.id)).toEqual(admin)
    })
  })
})

describe('DELETE /users/:id', () => {
  it('exclui outra conta, que não consegue mais entrar', async () => {
    const user = await createUser({ username: 'joao' })

    expect((await remove(user.id)).statusCode).toBe(204)

    expect(await login('joao', DEFAULT_PASSWORD)).toBe(401)
    expect(await prisma.user.count()).toBe(1)
  })

  it('recusa excluir a própria conta', async () => {
    const response = await remove(admin.id)
    expect(response.statusCode).toBe(409)
    expect(await prisma.user.count()).toBe(1)
  })

  it('responde 404 para uma conta inexistente', async () => {
    const response = await remove(UNKNOWN_ID)
    expect(response.statusCode).toBe(404)
    expect(response.json()).toEqual(NOT_FOUND)
  })
})

describe('conta inicial, vista por outro administrador', () => {
  beforeEach(async () => {
    headers = authHeaders(app, await createUser({ username: 'maria', role: 'ADMIN' }))
  })

  it('não pode ser rebaixada', async () => {
    const response = await put(admin.id, { name: 'Outro', role: 'COLABORADOR' })
    expect(response.statusCode).toBe(409)
    expect(response.json()).toEqual({
      message: 'O papel da conta inicial de administrador não pode ser alterado.',
    })
    expect(await find(admin.id)).toEqual(admin)
  })

  it('não pode ser excluída', async () => {
    const response = await remove(admin.id)
    expect(response.statusCode).toBe(409)
    expect(response.json()).toEqual({
      message: 'A conta inicial de administrador não pode ser excluída.',
    })
    expect(await find(admin.id)).toEqual(admin)
  })

  it('pode ter o nome editado e a senha redefinida', async () => {
    expect((await put(admin.id, { name: 'Chefe', role: 'ADMIN' })).statusCode).toBe(200)
    expect((await put(admin.id, { password: 'nova-senha' })).statusCode).toBe(200)
    expect(await login('admin', 'nova-senha')).toBe(200)
  })

  it('os outros administradores continuam podendo ser rebaixados e excluídos', async () => {
    const ana = await createUser({ username: 'ana', role: 'ADMIN' })
    expect((await put(ana.id, { role: 'COLABORADOR' })).statusCode).toBe(200)
    expect((await remove(ana.id)).statusCode).toBe(204)
  })

  it('um colaborador mais antigo não conta como conta inicial', async () => {
    await prisma.user.update({ where: { id: admin.id }, data: { role: 'COLABORADOR' } })
    const users = (await list()).json()
    expect(users).toMatchObject([
      { username: 'admin', isInitial: false },
      { username: 'maria', isInitial: true },
    ])
  })
})
