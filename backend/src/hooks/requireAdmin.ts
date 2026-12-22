import type { FastifyReply, FastifyRequest } from 'fastify'
import { requireAuth } from './requireAuth.js'

export async function requireAdmin(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  await requireAuth(request, reply)
  if (reply.sent) return reply

  if (request.user.role !== 'ADMIN') {
    return reply.status(403).send({ message: 'Acesso restrito a administradores.' })
  }
}
