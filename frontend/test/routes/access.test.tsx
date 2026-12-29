import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import { RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AuthProvider } from '@/hooks/useAuth'
import { queryClient } from '@/lib/queryClient'
import { router } from '@/routes'
import { json, mockApi } from '../helpers/api'
import { type TestUser, admin, employee, saveSession } from '../helpers/auth'

const adminPaths = ['/admin/calculator', '/admin/users']
const openPaths = [
  '/label-orders',
  '/admin/products',
  '/admin/products/p1/skus',
  '/admin/skus/s1',
  '/admin/skus/s1/barcodes',
]

// Usa as rotas reais do app. As telas podem carregar vazias: aqui só importa aonde a pessoa chega.
async function open(path: string, currentUser?: TestUser) {
  mockApi({
    'GET /auth/me': () => json(currentUser),
    'GET /products': () => json({ products: [], total: 0, totalPages: 0 }),
    'GET /label-orders': () => json({ orders: [], total: 0, totalPages: 0 }),
    'GET /users': () => json([]),
    'GET /skus/product/p1': () => json([]),
    'GET /barcodes/sku/s1': () => json([]),
  })
  await act(() => router.navigate(path))
  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  )
}
const expectPath = (path: string) =>
  waitFor(() => expect(router.state.location.pathname).toBe(path))
// Espera a resposta de /auth/me, porque é ela que decide o redirecionamento
const waitForUser = () =>
  waitFor(() => expect(queryClient.isFetching({ queryKey: ['me'] })).toBe(0))

describe('sem login', () => {
  it.each(['/', '/scanner', '/nao-existe', ...adminPaths, ...openPaths])(
    '%s leva ao login',
    async (path) => {
      await open(path)
      await expectPath('/login')
    },
  )
})

describe('colaborador', () => {
  it.each(['/', '/login', '/nao-existe', ...adminPaths])('%s leva ao scanner', async (path) => {
    saveSession(employee)
    await open(path, employee)
    await expectPath('/scanner')
  })

  it.each(openPaths)('abre %s', async (path) => {
    saveSession(employee)
    await open(path, employee)
    await waitForUser()
    await expectPath(path)
  })

  it('vê Produtos no menu, mas não Calculadora nem Usuários', async () => {
    saveSession(employee)
    await open('/scanner', employee)
    await screen.findByRole('link', { name: 'Produtos' })
    await waitForUser()
    expect(screen.queryByRole('link', { name: 'Calculadora' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Usuários' })).toBeNull()
  })
})

describe('administrador', () => {
  it.each(['/scanner', ...adminPaths, ...openPaths])('abre %s', async (path) => {
    saveSession(admin)
    await open(path, admin)
    await waitForUser()
    await expectPath(path)
  })
})

describe('papel alterado depois do login', () => {
  it('quem virou administrador abre as telas de administrador sem entrar de novo', async () => {
    saveSession(employee)
    await open('/admin/users', { ...employee, role: 'ADMIN' })
    await waitForUser()
    await expectPath('/admin/users')
  })

  it('quem deixou de ser administrador é levado ao scanner', async () => {
    saveSession(admin)
    await open('/admin/users', { ...admin, role: 'COLABORADOR' })
    await expectPath('/scanner')
  })
})
