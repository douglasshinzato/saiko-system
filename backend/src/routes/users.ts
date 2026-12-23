import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import bcrypt from 'bcryptjs'
import { prisma } from '../lib/prisma.js'
import { clearLoginAttempts } from '../lib/loginAttempts.js'
import { requireAdmin } from '../hooks/requireAdmin.js'
import { createUserSchema, updateUserSchema, userParamsSchema } from '../schemas/user.js'

// Conta inicial: o administrador mais antigo. Como ninguém pode rebaixá-la nem excluí-la, ela não muda.
const findInitialAdmin = () =>
  prisma.user.findFirst({
    where: { role: 'ADMIN' },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true },
  })

export const userRoutes: FastifyPluginAsyncZod = async (app) => {
  // Todas as rotas de usuário exigem ADMIN
  app.addHook('onRequest', requireAdmin)

  app.get('/', async (_request, reply) => {
    const users = await prisma.user.findMany({
      select: { id: true, name: true, username: true, role: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    })
    const initialAdmin = await findInitialAdmin()
    return reply.send(users.map((user) => ({ ...user, isInitial: user.id === initialAdmin?.id })))
  })

  app.post('/', { schema: { body: createUserSchema } }, async (request, reply) => {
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
  })

  app.put(
    '/:id',
    { schema: { params: userParamsSchema, body: updateUserSchema } },
    async (request, reply) => {
      const { id } = request.params
      const { name, username, role, password } = request.body

      const currentUser = await prisma.user.findUnique({ where: { id } })
      if (!currentUser) return reply.status(404).send({ message: 'Usuário não encontrado.' })

      if (id === request.user.id) {
        // Quem edita é sempre ADMIN, então isso também garante que reste ao menos um
        if (role && role !== currentUser.role) {
          return reply.status(409).send({ message: 'Você não pode alterar o seu próprio papel.' })
        }
        if (password) {
          return reply
            .status(409)
            .send({ message: 'Para trocar a sua senha, use a opção "Alterar senha".' })
        }
      }

      if (role && role !== currentUser.role && id === (await findInitialAdmin())?.id) {
        return reply
          .status(409)
          .send({ message: 'O papel da conta inicial de administrador não pode ser alterado.' })
      }

      if (username && username !== currentUser.username) {
        const existing = await prisma.user.findUnique({ where: { username } })
        if (existing) {
          return reply.status(409).send({ message: 'Username já está em uso.' })
        }
      }

      const passwordHash = password ? await bcrypt.hash(password, 12) : undefined

      const user = await prisma.user.update({
        where: { id },
        data: { name, username, role, passwordHash },
        select: { id: true, name: true, username: true, role: true, createdAt: true },
      })

      if (password) clearLoginAttempts(user.username)

      return reply.send(user)
    },
  )

  app.delete('/:id', { schema: { params: userParamsSchema } }, async (request, reply) => {
    const { id } = request.params

    if (id === request.user.id) {
      return reply.status(409).send({ message: 'Você não pode excluir a sua própria conta.' })
    }

    const user = await prisma.user.findUnique({ where: { id } })
    if (!user) return reply.status(404).send({ message: 'Usuário não encontrado.' })

    if (id === (await findInitialAdmin())?.id) {
      return reply
        .status(409)
        .send({ message: 'A conta inicial de administrador não pode ser excluída.' })
    }

    await prisma.user.delete({ where: { id } })
    return reply.status(204).send()
  })
}
