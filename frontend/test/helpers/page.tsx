import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '@/hooks/useAuth'
import { queryClient } from '@/lib/queryClient'

// Abre `path` em um app que só tem as telas informadas em `routes`
export function renderPage(path: string, routes: Record<string, ReactNode>) {
  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            {Object.entries(routes).map(([route, element]) => (
              <Route key={route} path={route} element={element} />
            ))}
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )
}

export const clickButton = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole('button', { name }))

// Abre o menu "…" de uma linha e escolhe a ação
export async function chooseAction(row: string, action: string) {
  await clickButton(`Ações de ${row}`)
  await userEvent.click(await screen.findByRole('menuitem', { name: action }))
}

// Troca o conteúdo do campo; um texto vazio só limpa
export async function fill(label: string, text: string) {
  const input = screen.getByLabelText(label)
  await userEvent.clear(input)
  if (text) await userEvent.type(input, text)
}
