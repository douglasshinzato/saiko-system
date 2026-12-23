import { randomUUID } from 'node:crypto'

// Repassa as etiquetas ao programa do computador da loja (print-agent), que busca os trabalhos
// na API porque ela não alcança a rede da loja. Tudo fica na memória: supõe uma única instância
// da API, e um trabalho que não chega à impressora é recusado na hora, sem ficar guardado.
export interface PrintJob {
  id: string
  tspl: string
}

export type PrintOutcome =
  | { status: 'sent' }
  | { status: 'failed'; message: string } // o programa não conseguiu falar com a impressora
  | { status: 'offline' } // o programa não está conectado
  | { status: 'unconfirmed' } // o programa recebeu, mas não respondeu

const PICKUP_MS = 3_000 // folga para o programa voltar a perguntar entre dois trabalhos
const RESULT_MS = 20_000

const queue: PrintJob[] = []
const agents: ((job: PrintJob) => void)[] = []
const results = new Map<string, (outcome: PrintOutcome) => void>()

const remove = <T>(list: T[], item: T) => {
  const index = list.indexOf(item)
  if (index >= 0) list.splice(index, 1)
  return index >= 0
}

export function printLabels(tspl: string): Promise<PrintOutcome> {
  const job = { id: randomUUID(), tspl }
  return new Promise((resolve) => {
    const finish = (outcome: PrintOutcome) => {
      clearTimeout(pickupTimer)
      clearTimeout(resultTimer)
      results.delete(job.id)
      resolve(outcome)
    }
    // Só responde "offline" se o trabalho ainda estava na fila, e portanto não será impresso
    const pickupTimer = setTimeout(() => {
      if (remove(queue, job)) finish({ status: 'offline' })
    }, PICKUP_MS)
    const resultTimer = setTimeout(() => finish({ status: 'unconfirmed' }), RESULT_MS)
    results.set(job.id, finish)

    const agent = agents.shift()
    if (agent) agent(job)
    else queue.push(job)
  })
}

// Espera o próximo trabalho; devolve null se `signal` for cancelado antes
export function nextJob(signal: AbortSignal): Promise<PrintJob | null> {
  const queued = queue.shift()
  if (queued) return Promise.resolve(queued)
  return new Promise((resolve) => {
    const stop = () => {
      remove(agents, deliver)
      resolve(null)
    }
    const deliver = (job: PrintJob) => {
      signal.removeEventListener('abort', stop)
      resolve(job)
    }
    agents.push(deliver)
    signal.addEventListener('abort', stop, { once: true })
  })
}

// Um resultado que chega depois do prazo é ignorado
export function finishJob(id: string, error: string | null) {
  results.get(id)?.(error === null ? { status: 'sent' } : { status: 'failed', message: error })
}
