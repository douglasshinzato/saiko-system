import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'

import { prisma } from '../lib/prisma.js'

export const healthRoutes: FastifyPluginAsyncZod = async (app) => {
  // Endpoint público — usado pelo cron de keep-alive do GitHub Actions
  // Executa uma query leve no banco para evitar que tanto o Render quanto o Neon durmam.
  app.get('/health', async (_request, reply) => {
    try {
      await prisma.$queryRaw`SELECT 1`
      return reply.send({ status: 'ok', db: 'connected', timestamp: new Date().toISOString() })
    } catch (err) {
      app.log.error(err)
      return reply.status(500).send({ status: 'error', db: 'disconnected' })
    }
  })
}
