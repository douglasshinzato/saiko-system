import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import bcrypt from 'bcryptjs'
import { prisma } from '../lib/prisma.js'
import { loginSchema } from '../schemas/auth.js'

export const authRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post('/login', { schema: { body: loginSchema } }, async (request, reply) => {
    const { username, password } = request.body

    const user = await prisma.user.findUnique({ where: { username } })
    if (!user) {
      return reply.status(401).send({ message: 'Credenciais inválidas.' })
    }

    const passwordMatch = await bcrypt.compare(password, user.passwordHash)
    if (!passwordMatch) {
      return reply.status(401).send({ message: 'Credenciais inválidas.' })
    }

    const token = app.jwt.sign(
      { id: user.id, name: user.name, role: user.role },
      { expiresIn: '30d' },
    )

    return reply.send({ token, user: { id: user.id, name: user.name, role: user.role } })
  })
}
