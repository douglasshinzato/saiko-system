import type { Prisma } from '@prisma/client'
import { prisma } from './prisma.js'

const CATALOG_LOCK = 1 // número combinado só entre as alterações do catálogo

// Resposta de uma rota, enviada só depois que a transação termina: antes disso, a gravação ainda
// pode falhar ou não aparecer para a próxima consulta
export interface Answer {
  status: number
  body?: unknown
}

// Faz uma alteração do catálogo por vez. As regras de produto e SKU repetidos e de exclusão do
// último SKU conferem o banco antes de gravar; duas ao mesmo tempo passariam pela conferência.
// Dentro de `run`, toda consulta precisa usar `tx`. A trava é solta no fim da transação.
export const changeCatalog = <T>(run: (tx: Prisma.TransactionClient) => Promise<T>) =>
  prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CATALOG_LOCK}::bigint)`
    return run(tx)
  })
