import type { FastifyReply, FastifyRequest } from 'fastify'
import { requireAuth } from './requireAuth.js'

export async function requireAdmin(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  await requireAuth(request, reply)

  const user = request.user as { role: string } | undefined
  if (user?.role !== 'ADMIN') {
    reply.status(403).send({ message: 'Acesso restrito a administradores.' })
  }
}
