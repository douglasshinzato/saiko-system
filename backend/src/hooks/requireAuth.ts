import type { FastifyReply, FastifyRequest } from 'fastify'

export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  try {
    await request.jwtVerify()
  } catch {
    reply.status(401).send({ message: 'Token inválido ou ausente.' })
  }
}
