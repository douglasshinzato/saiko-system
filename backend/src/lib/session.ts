import { createHmac } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import type { User } from '@prisma/client'

type SessionUser = Pick<User, 'id' | 'name' | 'role' | 'passwordHash'>

// Marca o token com a senha vigente: ao trocar a senha, os tokens antigos deixam de valer
export function sessionVersion(passwordHash: string): string {
  return createHmac('sha256', process.env.JWT_SECRET!).update(passwordHash).digest('base64url')
}

export function signSessionToken(app: FastifyInstance, user: SessionUser): string {
  return app.jwt.sign(
    { id: user.id, name: user.name, role: user.role, sv: sessionVersion(user.passwordHash) },
    { expiresIn: '30d' },
  )
}
