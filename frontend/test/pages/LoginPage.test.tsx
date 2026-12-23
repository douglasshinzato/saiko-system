import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '@/hooks/useAuth'
import { queryClient } from '@/lib/queryClient'
import LoginPage from '@/pages/LoginPage'
import { json, mockApi } from '../helpers/api'
import { employee, tokenFor } from '../helpers/auth'

const toastError = vi.spyOn(toast, 'error')
beforeEach(() => toastError.mockClear())

function renderLogin(login: () => Response | Promise<Response>) {
  const loginHandler = vi.fn(login)
  mockApi({ 'POST /auth/login': loginHandler, 'GET /auth/me': () => json(employee) })
  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/scanner" element={<p>Tela do scanner</p>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )
  return loginHandler
}

const submitButton = () => screen.getByRole<HTMLButtonElement>('button')

async function fillAndSubmit() {
  await userEvent.type(screen.getByLabelText('Usuário'), 'joao')
  await userEvent.type(screen.getByLabelText('Senha'), 'senha123')
  await userEvent.click(submitButton())
}

describe('LoginPage', () => {
  it('entra, salva a sessão e vai para o scanner', async () => {
    const login = renderLogin(() => json({ token: tokenFor(employee) }))
    await fillAndSubmit()
    await screen.findByText('Tela do scanner')
    expect(login).toHaveBeenCalledExactlyOnceWith({ username: 'joao', password: 'senha123' })
    expect(localStorage.getItem('saiko-token')).toBe(tokenFor(employee))
  })

  it('exige usuário e senha antes de chamar a API', async () => {
    const login = renderLogin(() => json({}))
    await userEvent.click(submitButton())
    await screen.findByText('Informe o usuário')
    screen.getByText('Informe a senha')
    expect(login).not.toHaveBeenCalled()
  })

  it.each([
    [
      'senha errada',
      () => json({ message: 'Credenciais inválidas.' }, 401),
      'Usuário ou senha incorretos.',
    ],
    [
      'usuário bloqueado',
      () => json({ message: 'Muitas senhas erradas.' }, 429),
      'Muitas senhas erradas.',
    ],
    ['erro da API', () => json({ message: 'Erro interno' }, 500), 'Erro interno'],
    [
      'falha de conexão',
      () => Promise.reject(new TypeError('Failed to fetch')),
      'Não foi possível conectar ao servidor.',
    ],
  ])(
    'em caso de %s, mostra a mensagem certa e continua no login',
    async (_case, response, message) => {
      renderLogin(response)
      await fillAndSubmit()
      await waitFor(() => expect(toastError).toHaveBeenCalledExactlyOnceWith(message))
      expect(submitButton().disabled).toBe(false)
      expect(localStorage.getItem('saiko-token')).toBeNull()
    },
  )

  it('bloqueia o botão enquanto a API não responde', async () => {
    renderLogin(() => new Promise<Response>(() => {}))
    await fillAndSubmit()
    await screen.findByText('Entrando…')
    expect(submitButton().disabled).toBe(true)
  })
})
