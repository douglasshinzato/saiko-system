import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import bcrypt from 'bcryptjs'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../hooks/requireAuth.js'
import { BLOCK_MINUTES, clearLoginAttempts, startLoginAttempt } from '../lib/loginAttempts.js'
import { signSessionToken } from '../lib/session.js'
import { changePasswordSchema, loginSchema } from '../schemas/auth.js'

export const authRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post('/login', { schema: { body: loginSchema } }, async (request, reply) => {
    const { username, password } = request.body

    if (!startLoginAttempt(username)) {
      return reply.status(429).send({
        message: `Muitas senhas erradas. Tente de novo em ${BLOCK_MINUTES} minutos ou peça a um administrador para redefinir a sua senha.`,
      })
    }

    const user = await prisma.user.findUnique({ where: { username } })
    if (!user) {
      return reply.status(401).send({ message: 'Credenciais inválidas.' })
    }

    const passwordMatch = await bcrypt.compare(password, user.passwordHash)
    if (!passwordMatch) {
      return reply.status(401).send({ message: 'Credenciais inválidas.' })
    }

    clearLoginAttempts(username)
    const token = signSessionToken(app, user)

    return reply.send({ token, user: { id: user.id, name: user.name, role: user.role } })
  })

  // GET — dados atuais de quem está logado
  app.get('/me', { onRequest: [requireAuth] }, async (request, reply) => {
    return reply.send(request.user)
  })

  // PUT — trocar a própria senha (todos os autenticados)
  app.put(
    '/password',
    { schema: { body: changePasswordSchema }, onRequest: [requireAuth] },
    async (request, reply) => {
      const { currentPassword, newPassword } = request.body

      const user = await prisma.user.findUniqueOrThrow({ where: { id: request.user.id } })

      const passwordMatch = await bcrypt.compare(currentPassword, user.passwordHash)
      if (!passwordMatch) {
        // 400 e não 401: a sessão continua válida
        return reply.status(400).send({ message: 'Senha atual incorreta.' })
      }

      const updated = await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await bcrypt.hash(newPassword, 12) },
      })

      // A troca invalida os tokens anteriores; o novo mantém esta sessão ativa
      return reply.send({ token: signSessionToken(app, updated) })
    },
  )
}
