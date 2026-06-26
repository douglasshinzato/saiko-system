import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  target: 'node22',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  splitting: false,
  bundle: true,
  // Externalizar apenas o que precisa ser resolvido em runtime
  external: ['@prisma/client', '@neondatabase/serverless'],
})
