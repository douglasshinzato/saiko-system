import '@fastify/jwt'
import type { Role } from '@prisma/client'

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { id: string; name: string; role: Role; sv: string }
    user: { id: string; name: string; role: Role }
  }
}
