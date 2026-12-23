import { createHash, timingSafeEqual } from 'node:crypto'
import type { FastifyReply, FastifyRequest } from 'fastify'

const digest = (text: string) => createHash('sha256').update(text).digest()

// O programa do computador da loja se identifica por uma chave própria, e não por uma conta
export async function requirePrintAgent(request: FastifyRequest, reply: FastifyReply) {
  const token = process.env.PRINT_AGENT_TOKEN
  const sent = request.headers.authorization ?? ''
  if (!token || !timingSafeEqual(digest(sent), digest(`Bearer ${token}`))) {
    return reply.status(401).send({ message: 'Chave de impressão inválida ou ausente.' })
  }
}
