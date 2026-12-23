import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider, useAuth } from '@/hooks/useAuth'
import { api } from '@/lib/api'
import { queryClient } from '@/lib/queryClient'
import { json, mockApi } from '../helpers/api'
import { admin, employee, saveSession, tokenFor } from '../helpers/auth'

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>{children}</AuthProvider>
  </QueryClientProvider>
)
const renderAuth = () => renderHook(() => useAuth(), { wrapper })
const savedToken = () => localStorage.getItem('saiko-token')

afterEach(() => vi.restoreAllMocks())

describe('ao abrir o app', () => {
  it('sem sessão salva, ninguém está logado e a API não é chamada', () => {
    const fetchMock = mockApi({})
    const { result } = renderAuth()
    expect(result.current).toMatchObject({ user: null, isAuthenticated: false, isAdmin: false })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('com sessão salva, continua logado', async () => {
    mockApi({ 'GET /auth/me': () => json(admin) })
    saveSession(admin)
    const { result } = renderAuth()
    expect(result.current).toMatchObject({ user: admin, isAuthenticated: true, isAdmin: true })
    await waitFor(() => expect(result.current.isLoadingUser).toBe(false))
  })

  it.each(['João', 'Conceição', 'Zoë ÿ', '日本'])('lê o nome %s do token', (name) => {
    mockApi({ 'GET /auth/me': () => new Promise<Response>(() => {}) })
    saveSession({ ...employee, name })
    expect(renderAuth().result.current.user?.name).toBe(name)
  })

  it('descarta um token salvo que não dá para ler', () => {
    mockApi({})
    localStorage.setItem('saiko-token', 'quebrado')
    expect(renderAuth().result.current.isAuthenticated).toBe(false)
    expect(savedToken()).toBeNull()
  })

  it('usa o nome e o papel atuais da API, e não os do token', async () => {
    mockApi({ 'GET /auth/me': () => json({ ...employee, name: 'João Silva', role: 'ADMIN' }) })
    saveSession(employee)
    const { result } = renderAuth()
    await waitFor(() => expect(result.current.user?.name).toBe('João Silva'))
    expect(result.current.isAdmin).toBe(true)
  })
})

describe('entrar e sair', () => {
  it('entrar salva o token e identifica o usuário', async () => {
    mockApi({ 'GET /auth/me': () => json(employee) })
    const { result } = renderAuth()

    act(() => result.current.login(tokenFor(employee)))

    expect(savedToken()).toBe(tokenFor(employee))
    expect(result.current).toMatchObject({ user: employee, isAuthenticated: true, isAdmin: false })
    await waitFor(() => expect(result.current.isLoadingUser).toBe(false))
  })

  it('sair apaga o token e os dados em cache', async () => {
    mockApi({ 'GET /auth/me': () => json(admin) })
    saveSession(admin)
    const { result } = renderAuth()
    await waitFor(() => expect(result.current.isLoadingUser).toBe(false))
    queryClient.setQueryData(['products'], [{ id: '1' }])

    act(() => result.current.logout())

    expect(result.current).toMatchObject({ user: null, token: null, isAuthenticated: false })
    expect(savedToken()).toBeNull()
    expect(queryClient.getQueryData(['products'])).toBeUndefined()
  })
})

describe('sessão encerrada pela API', () => {
  it('sai e avisa quando a API recusa o token', async () => {
    const toastError = vi.spyOn(toast, 'error')
    mockApi({
      'GET /auth/me': () => json(admin),
      'GET /products': () => json({ message: 'Sessão expirada. Entre novamente.' }, 401),
    })
    saveSession(admin)
    const { result } = renderAuth()
    await waitFor(() => expect(result.current.isLoadingUser).toBe(false))

    await act(() => api.get('/products').catch(() => {}))

    expect(result.current.isAuthenticated).toBe(false)
    expect(savedToken()).toBeNull()
    expect(toastError).toHaveBeenCalledExactlyOnceWith('Sua sessão expirou. Entre novamente.')
  })

  it('continua logado quando a API está fora do ar', async () => {
    const fetchMock = mockApi({
      'GET /auth/me': () => Promise.reject(new TypeError('Failed to fetch')),
    })
    saveSession(admin)
    const { result } = renderAuth()
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(result.current).toMatchObject({ user: admin, isAuthenticated: true })
    expect(savedToken()).not.toBeNull()
  })
})
