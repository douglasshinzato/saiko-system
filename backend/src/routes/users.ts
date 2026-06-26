import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import bcrypt from 'bcryptjs'
import { prisma } from '../lib/prisma.js'
import { requireAdmin } from '../hooks/requireAdmin.js'
import { createUserSchema, updateUserSchema, userParamsSchema } from '../schemas/user.js'

export const userRoutes: FastifyPluginAsyncZod = async (app) => {
  // Todas as rotas de usuário exigem ADMIN
  app.addHook('onRequest', requireAdmin)

  app.get('/', async (_request, reply) => {
    const users = await prisma.user.findMany({
      select: { id: true, name: true, username: true, role: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    })
    return reply.send(users)
  })

  app.post(
    '/',
    { schema: { body: createUserSchema } },
    async (request, reply) => {
      const { name, username, password, role } = request.body

      const existing = await prisma.user.findUnique({ where: { username } })
      if (existing) {
        return reply.status(409).send({ message: 'Username já está em uso.' })
      }

      const passwordHash = await bcrypt.hash(password, 12)
      const user = await prisma.user.create({
        data: { name, username, passwordHash, role },
        select: { id: true, name: true, username: true, role: true, createdAt: true },
      })

      return reply.status(201).send(user)
    },
  )

  app.put(
    '/:id',
    { schema: { params: userParamsSchema, body: updateUserSchema } },
    async (request, reply) => {
      const { id } = request.params
      const { name, username, role, password } = request.body

      const data: Record<string, unknown> = { name, username, role }
      if (password) {
        data.passwordHash = await bcrypt.hash(password, 12)
      }

      const user = await prisma.user.update({
        where: { id },
        data,
        select: { id: true, name: true, username: true, role: true, createdAt: true },
      })

      return reply.send(user)
    },
  )

  app.delete(
    '/:id',
    { schema: { params: userParamsSchema } },
    async (request, reply) => {
      const { id } = request.params
      await prisma.user.delete({ where: { id } })
      return reply.status(204).send()
    },
  )
}
