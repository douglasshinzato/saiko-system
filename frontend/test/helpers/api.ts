import { vi } from 'vitest'

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

type Handler = (body: unknown) => Response | Promise<Response>

// Simula a API: cada chave é "MÉTODO /caminho". Uma chamada não prevista falha com 404.
export function mockApi(handlers: Record<string, Handler>) {
  const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    const key = `${init?.method ?? 'GET'} ${String(input).replace('http://api.test', '')}`
    const handler = handlers[key]
    if (!handler) return json({ message: `Chamada não simulada: ${key}` }, 404)
    return handler(init?.body ? JSON.parse(String(init.body)) : undefined)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
