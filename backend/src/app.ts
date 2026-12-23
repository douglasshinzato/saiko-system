import Fastify, { type FastifyServerOptions } from 'fastify'
import { fastifyJwt } from '@fastify/jwt'
import { fastifyCors } from '@fastify/cors'
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod'

import { authRoutes } from './routes/auth.js'
import { userRoutes } from './routes/users.js'
import { productRoutes } from './routes/products.js'
import { skuRoutes } from './routes/skus.js'
import { barcodeRoutes } from './routes/barcodes.js'
import { lookupRoutes } from './routes/lookup.js'
import { labelOrderRoutes } from './routes/labelOrders.js'
import { printAgentRoutes } from './routes/printAgent.js'
import { healthRoutes } from './routes/health.js'

// Monta a API sem abrir porta: o server.ts chama listen e os testes usam app.inject
export async function buildApp(options: FastifyServerOptions = {}) {
  const app = Fastify(options)

  // Zod type provider
  app.setValidatorCompiler(validatorCompiler)
  app.setSerializerCompiler(serializerCompiler)

  // Plugins
  await app.register(fastifyCors, {
    origin:
      process.env.FRONTEND_URL && process.env.FRONTEND_URL !== '*' ? process.env.FRONTEND_URL : '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })

  await app.register(fastifyJwt, {
    secret: process.env.JWT_SECRET!,
  })

  // Rotas
  await app.register(healthRoutes)
  await app.register(authRoutes, { prefix: '/auth' })
  await app.register(userRoutes, { prefix: '/users' })
  await app.register(productRoutes, { prefix: '/products' })
  await app.register(skuRoutes, { prefix: '/skus' })
  await app.register(barcodeRoutes, { prefix: '/barcodes' })
  await app.register(lookupRoutes, { prefix: '/lookup' })
  await app.register(labelOrderRoutes, { prefix: '/label-orders' })
  await app.register(printAgentRoutes, { prefix: '/print-agent' })

  return app
}
