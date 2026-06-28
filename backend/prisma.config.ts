import path from 'node:path'
import { defineConfig } from 'prisma/config'
import { PrismaNeon } from '@prisma/adapter-neon'

export default defineConfig({
  schema: path.join(import.meta.dirname, 'prisma/schema.prisma'),
  migrate: {
    async adapter(env) {
      return new PrismaNeon({ connectionString: env.DATABASE_URL })
    },
  },
})
