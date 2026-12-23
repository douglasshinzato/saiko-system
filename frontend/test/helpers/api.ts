import { vi } from 'vitest'

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

type Handler = (body: unknown, query?: URLSearchParams) => Response | Promise<Response>

// Simula a API: cada chave é "MÉTODO /caminho", sem a query string, que chega em `query`.
// Uma chamada não prevista falha com 404.
export function mockApi(handlers: Record<string, Handler>) {
  const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    const [path, query] = String(input).replace('http://api.test', '').split('?')
    const key = `${init?.method ?? 'GET'} ${path}`
    const handler = handlers[key]
    if (!handler) return json({ message: `Chamada não simulada: ${key}` }, 404)
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    return query === undefined ? handler(body) : handler(body, new URLSearchParams(query))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
