import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api, setUnauthorizedHandler } from '@/lib/api'

const fetchMock = vi.fn<typeof fetch>()

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const lastCall = () => {
  const [url, init] = fetchMock.mock.lastCall!
  return { url, ...init, headers: init!.headers as Record<string, string> }
}

beforeEach(() => {
  localStorage.clear()
  fetchMock.mockReset().mockImplementation(async () => json({ ok: true }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => setUnauthorizedHandler(null))

describe('requisições', () => {
  it('busca no endereço da API e devolve o JSON', async () => {
    fetchMock.mockResolvedValue(json([{ id: '1' }]))
    expect(await api.get('/products')).toEqual([{ id: '1' }])
    expect(lastCall()).toMatchObject({ url: 'http://api.test/products', method: 'GET' })
  })

  it.each(['post', 'put'] as const)('%s envia o corpo como JSON', async (method) => {
    await api[method]('/products', { name: 'Chinu Sure' })
    expect(lastCall()).toMatchObject({
      method: method.toUpperCase(),
      body: '{"name":"Chinu Sure"}',
      headers: { 'Content-Type': 'application/json' },
    })
  })

  it('não declara JSON quando não há corpo, porque o Fastify recusaria o DELETE', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
    expect(await api.delete('/products/1')).toBeUndefined()
    expect(lastCall().method).toBe('DELETE')
    expect(lastCall().headers).not.toHaveProperty('Content-Type')
  })
})

describe('token', () => {
  it('envia o token salvo', async () => {
    localStorage.setItem('saiko-token', 'abc')
    await api.get('/products')
    expect(lastCall().headers.Authorization).toBe('Bearer abc')
  })

  it('não envia nada sem token ou com skipAuth', async () => {
    await api.get('/products')
    expect(lastCall().headers).not.toHaveProperty('Authorization')

    localStorage.setItem('saiko-token', 'abc')
    await api.post('/auth/login', {}, { skipAuth: true })
    expect(lastCall().headers).not.toHaveProperty('Authorization')
  })
})

describe('erros', () => {
  it('traz o status e a mensagem da API', async () => {
    fetchMock.mockResolvedValue(json({ message: 'Produto não encontrado.' }, 404))
    const error = await api.get('/products/1').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 404, message: 'Produto não encontrado.' })
  })

  it.each([
    ['sem JSON', () => new Response('<html>Bad Gateway</html>', { status: 502 })],
    ['sem mensagem', () => json({}, 502)],
  ])('usa uma mensagem padrão em respostas %s', async (_case, response) => {
    fetchMock.mockResolvedValue(response())
    await expect(api.get('/products')).rejects.toMatchObject({
      status: 502,
      message: 'Erro desconhecido',
    })
  })

  it('repassa a falha de conexão sem transformá-la em ApiError', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    const error = await api.get('/products').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(TypeError)
  })
})

describe('sessão encerrada', () => {
  const onUnauthorized = vi.fn()

  beforeEach(() => {
    onUnauthorized.mockReset()
    setUnauthorizedHandler(onUnauthorized)
  })

  it('avisa quando a API recusa o token atual', async () => {
    localStorage.setItem('saiko-token', 'abc')
    fetchMock.mockResolvedValue(json({ message: 'Sessão expirada.' }, 401))
    await expect(api.get('/products')).rejects.toMatchObject({ status: 401 })
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })

  it('não avisa em senha errada no login', async () => {
    localStorage.setItem('saiko-token', 'abc')
    fetchMock.mockResolvedValue(json({ message: 'Credenciais inválidas.' }, 401))
    await expect(api.post('/auth/login', {}, { skipAuth: true })).rejects.toMatchObject({
      status: 401,
    })
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it('não avisa em falta de permissão', async () => {
    localStorage.setItem('saiko-token', 'abc')
    fetchMock.mockResolvedValue(json({ message: 'Acesso restrito.' }, 403))
    await expect(api.get('/users')).rejects.toMatchObject({ status: 403 })
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it('ignora a recusa de um token que já foi trocado', async () => {
    localStorage.setItem('saiko-token', 'antigo')
    fetchMock.mockImplementation(async () => {
      localStorage.setItem('saiko-token', 'novo')
      return json({ message: 'Sessão expirada.' }, 401)
    })
    await expect(api.get('/products')).rejects.toMatchObject({ status: 401 })
    expect(onUnauthorized).not.toHaveBeenCalled()
  })
})
