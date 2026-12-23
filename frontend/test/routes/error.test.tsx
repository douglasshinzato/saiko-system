import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { RouterProvider } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { AuthProvider } from '@/hooks/useAuth'
import { queryClient } from '@/lib/queryClient'
import { router } from '@/routes'
import { json, mockApi } from '../helpers/api'
import { employee, saveSession } from '../helpers/auth'

// Como acontece quando o arquivo da tela não existe mais depois de uma atualização
vi.mock('@/pages/LabelOrdersPage', () => {
  throw new Error('Failed to fetch dynamically imported module')
})

it('uma tela que não carrega mostra o erro em português', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  saveSession(employee)
  mockApi({ 'GET /auth/me': () => json(employee) })
  await act(() => router.navigate('/label-orders'))
  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  )
  await screen.findByRole('heading', { name: 'Não foi possível abrir esta tela' })
  screen.getByRole('button', { name: 'Recarregar' })
  expect(screen.queryByText(/Unexpected Application Error/)).toBeNull()
})
