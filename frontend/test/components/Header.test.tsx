import { screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { Header } from '@/components/layout/Header'
import { queryClient } from '@/lib/queryClient'
import { json, mockApi } from '../helpers/api'
import { type TestUser, admin, employee, saveSession } from '../helpers/auth'
import { renderPage } from '../helpers/page'

function openHeader(user: TestUser, count: () => number) {
  saveSession(user)
  const list = vi.fn((_body: unknown, query?: URLSearchParams) => {
    expect(query!.get('status')).toBe('PENDING')
    return json({ orders: [], total: count(), totalPages: 1 })
  })
  mockApi({ 'GET /auth/me': () => json(user), 'GET /label-orders': list })
  renderPage('/', { '/': <Header /> })
  return list
}

it('mostra ao administrador os pedidos pendentes e acompanha as mudanças', async () => {
  let count = 120
  openHeader(admin, () => count)
  await screen.findByRole('button', { name: 'Etiquetas (120 pendentes)' })
  screen.getByText('99+')

  count = 1
  await queryClient.invalidateQueries({ queryKey: ['label-orders'] })
  await screen.findByRole('button', { name: 'Etiquetas (1 pendente)' })

  count = 0
  await queryClient.invalidateQueries({ queryKey: ['label-orders'] })
  await screen.findByRole('button', { name: 'Etiquetas' })
})

it('não consulta nem mostra a contagem ao colaborador', async () => {
  const list = openHeader(employee, () => 3)
  await waitFor(() => expect(queryClient.isFetching()).toBe(0))
  screen.getByRole('button', { name: 'Etiquetas' })
  expect(list).not.toHaveBeenCalled()
})
