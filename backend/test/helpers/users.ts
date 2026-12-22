import bcrypt from 'bcryptjs'
import type { FastifyInstance } from 'fastify'
import type { Role, User } from '@prisma/client'
import { prisma } from '../../src/lib/prisma.js'
import { signSessionToken } from '../../src/lib/session.js'

export const DEFAULT_PASSWORD = 'senha123'

export async function createUser(
  data: { username: string; name?: string; role?: Role; password?: string },
): Promise<User> {
  const { username, name = username, role = 'COLABORADOR', password = DEFAULT_PASSWORD } = data
  // Custo mínimo do bcrypt, só para os testes serem rápidos
  const passwordHash = await bcrypt.hash(password, 4)
  return prisma.user.create({ data: { username, name, role, passwordHash } })
}

export function bearer(token: string) {
  return { authorization: `Bearer ${token}` }
}

export function authHeaders(app: FastifyInstance, user: User) {
  return bearer(signSessionToken(app, user))
}
