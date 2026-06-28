import path from 'node:path'
import fs from 'node:fs'

if (fs.existsSync(path.join(process.cwd(), '.env'))) {
  process.loadEnvFile()
}

import { defineConfig, env } from '@prisma/config'

export default defineConfig({
  schema: path.join(import.meta.dirname, 'prisma/schema.prisma'),
  datasource: {
    url: env('DATABASE_URL'),
  },
})
