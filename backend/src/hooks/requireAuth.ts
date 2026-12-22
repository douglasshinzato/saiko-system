import type { FastifyReply, FastifyRequest } from 'fastify'
import { prisma } from '../lib/prisma.js'
import { sessionVersion } from '../lib/session.js'

export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  let payload: { id: string; sv?: string }
  try {
    payload = await request.jwtVerify<{ id: string; sv?: string }>()
  } catch {
    return reply.status(401).send({ message: 'Token inválido ou ausente.' })
  }

  // O token vale por 30 dias: confere no banco se a conta ainda existe, se a senha
  // não mudou e qual é o papel atual
  const user = await prisma.user.findUnique({ where: { id: payload.id } })
  if (!user || payload.sv !== sessionVersion(user.passwordHash)) {
    return reply.status(401).send({ message: 'Sessão expirada. Entre novamente.' })
  }

  request.user = { id: user.id, name: user.name, role: user.role }
}
