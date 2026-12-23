import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Header } from '@/components/layout/Header'
import { json, mockApi } from '../helpers/api'
import { employee, saveSession, tokenFor } from '../helpers/auth'
import { clickButton, fill, renderPage } from '../helpers/page'

const toastError = vi.spyOn(toast, 'error')
beforeEach(() => toastError.mockClear())

// Abre pelo menu do cabeçalho, como a pessoa faz
async function openDialog(respond: () => Response) {
  const change = vi.fn(respond)
  saveSession(employee)
  mockApi({ 'GET /auth/me': () => json(employee), 'PUT /auth/password': change })
  renderPage('/scanner', { '/scanner': <Header /> })
  await clickButton('Minha conta')
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Alterar senha' }))
  await screen.findByRole('dialog')
  return change
}

async function submit(current: string, next: string, confirm: string) {
  await fill('Senha atual', current)
  await fill('Nova senha', next)
  await fill('Confirmar nova senha', confirm)
  await clickButton('Salvar')
}

describe('ChangePasswordDialog', () => {
  it('troca a senha e continua logado com o novo token', async () => {
    const newToken = tokenFor({ ...employee, name: 'João Novo' })
    const change = await openDialog(() => json({ token: newToken }))
    await submit('antiga1', 'nova123', 'nova123')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(change).toHaveBeenCalledExactlyOnceWith({
      currentPassword: 'antiga1',
      newPassword: 'nova123',
    })
    expect(localStorage.getItem('saiko-token')).toBe(newToken)
  })

  it.each([
    ['sem a senha atual', '', 'nova123', 'nova123', 'Informe a senha atual'],
    ['com senha nova curta', 'antiga1', '12345', '12345', 'Use ao menos 6 caracteres'],
    ['com confirmação diferente', 'antiga1', 'nova123', 'nova124', 'As senhas não coincidem'],
  ])('não envia %s', async (_case, current, next, confirm, message) => {
    const change = await openDialog(() => json({}))
    await submit(current, next, confirm)
    await screen.findByText(message)
    expect(change).not.toHaveBeenCalled()
  })

  it('senha atual errada mostra o motivo e mantém a sessão', async () => {
    await openDialog(() => json({ message: 'Senha atual incorreta.' }, 400))
    await submit('errada', 'nova123', 'nova123')
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledExactlyOnceWith('Senha atual incorreta.'),
    )
    screen.getByRole('dialog')
    expect(localStorage.getItem('saiko-token')).toBe(tokenFor(employee))
  })
})
