import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { finishJob, nextJob } from '../lib/printQueue.js'
import { requirePrintAgent } from '../hooks/requirePrintAgent.js'

const POLL_MS = 25_000

// Rotas do programa que roda no computador da loja (backend/print-agent)
export const printAgentRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('onRequest', requirePrintAgent)

  // GET — próximo trabalho. Segura a resposta até haver um; sem nenhum, responde 204.
  // Com wait=false responde logo: o programa confere a conexão ao abrir.
  const querystring = z.object({ wait: z.enum(['true', 'false']).default('true') })
  app.get('/jobs/next', { schema: { querystring } }, async (request, reply) => {
    if (request.query.wait === 'false') return reply.status(204).send()

    const disconnected = new AbortController()
    reply.raw.on('close', () => disconnected.abort())
    const job = await nextJob(AbortSignal.any([disconnected.signal, AbortSignal.timeout(POLL_MS)]))
    if (!job) return reply.status(204).send()
    return reply.send(job)
  })

  // POST — resultado de um trabalho: `error` é null se a impressora o recebeu
  app.post(
    '/jobs/:id/result',
    {
      schema: {
        params: z.object({ id: z.string().uuid() }),
        body: z.object({ error: z.string().max(500).nullable() }),
      },
    },
    async (request, reply) => {
      finishJob(request.params.id, request.body.error)
      return reply.status(204).send()
    },
  )
}
