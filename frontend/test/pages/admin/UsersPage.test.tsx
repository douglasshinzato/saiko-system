import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import UsersPage from '@/pages/admin/UsersPage'
import type { User } from '@/types/api'
import { json, mockApi } from '../../helpers/api'
import { admin, employee, saveSession } from '../../helpers/auth'
import { chooseAction, clickButton, fill, renderPage } from '../../helpers/page'

const toastError = vi.spyOn(toast, 'error')
beforeEach(() => toastError.mockClear())

const createdAt = '2026-01-15T12:00:00.000Z'
const conceicao: User = { ...admin, username: 'conceicao', createdAt }
const joao: User = { ...employee, username: 'joao', createdAt }

async function openPage(users: User[], handlers: Parameters<typeof mockApi>[0] = {}) {
  saveSession(admin)
  mockApi({ 'GET /auth/me': () => json(admin), 'GET /users': () => json(users), ...handlers })
  renderPage('/admin/users', { '/admin/users': <UsersPage /> })
  await screen.findByText('(você)')
}

async function actionsOf(name: string) {
  await clickButton(`Ações de ${name}`)
  const actions = screen.getAllByRole('menuitem').map((item) => item.textContent?.trim())
  await userEvent.keyboard('{Escape}')
  return actions
}

async function chooseRole(name: string) {
  await userEvent.click(screen.getByRole('combobox', { name: 'Papel' }))
  await userEvent.click(await screen.findByRole('option', { name }))
}

describe('a própria conta', () => {
  it('não oferece excluir nem redefinir senha', async () => {
    await openPage([conceicao, joao])
    expect(await actionsOf('Conceição')).toEqual(['Editar'])
    expect(await actionsOf('João')).toEqual(['Editar', 'Redefinir senha', 'Excluir'])
  })

  it('não deixa mudar o próprio papel', async () => {
    await openPage([conceicao])
    await chooseAction('Conceição', 'Editar')
    expect(screen.getByRole<HTMLButtonElement>('combobox', { name: 'Papel' }).disabled).toBe(true)
  })
})

describe('cadastro', () => {
  it('cria um colaborador por padrão e atualiza a lista', async () => {
    const users = [conceicao]
    const create = vi.fn(() => {
      users.push(joao)
      return json(joao, 201)
    })
    await openPage(users, { 'POST /users': create })
    await clickButton('Novo Usuário')
    await fill('Nome', ' João ')
    await fill('Usuário (para entrar)', 'joao')
    await fill('Senha inicial', 'senha123')
    await clickButton('Salvar')
    await screen.findByText('João')
    expect(create).toHaveBeenCalledExactlyOnceWith({
      name: 'João',
      username: 'joao',
      password: 'senha123',
      role: 'COLABORADOR',
    })
  })

  it('cria um administrador', async () => {
    const create = vi.fn(() => json(joao, 201))
    await openPage([conceicao], { 'POST /users': create })
    await clickButton('Novo Usuário')
    await fill('Nome', 'João')
    await fill('Usuário (para entrar)', 'joao')
    await fill('Senha inicial', 'senha123')
    await chooseRole('Administrador')
    await clickButton('Salvar')
    await waitFor(() =>
      expect(create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ role: 'ADMIN' })),
    )
  })

  it('exige nome, usuário com 3 letras e senha com 6', async () => {
    const create = vi.fn(() => json(joao, 201))
    await openPage([conceicao], { 'POST /users': create })
    await clickButton('Novo Usuário')
    await fill('Nome', '  ')
    await fill('Usuário (para entrar)', 'jo')
    await fill('Senha inicial', '12345')
    await clickButton('Salvar')
    await screen.findByText('Obrigatório')
    screen.getByText('Use ao menos 3 caracteres')
    screen.getByText('Use ao menos 6 caracteres')
    expect(create).not.toHaveBeenCalled()
  })

  it('usuário repetido mostra o motivo e mantém o formulário aberto', async () => {
    await openPage([conceicao], {
      'POST /users': () => json({ message: 'Username já está em uso.' }, 409),
    })
    await clickButton('Novo Usuário')
    await fill('Nome', 'João')
    await fill('Usuário (para entrar)', 'conceicao')
    await fill('Senha inicial', 'senha123')
    await clickButton('Salvar')
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledExactlyOnceWith('Username já está em uso.'),
    )
    screen.getByRole('dialog')
  })
})

describe('outras contas', () => {
  it('edita os dados e o papel sem mexer na senha', async () => {
    const users = [conceicao, joao]
    const update = vi.fn(() => {
      users[1] = { ...joao, name: 'João Silva', role: 'ADMIN' }
      return json(users[1])
    })
    await openPage(users, { 'PUT /users/u2': update })
    await chooseAction('João', 'Editar')
    expect(screen.queryByLabelText(/Senha/)).toBeNull()
    await fill('Nome', 'João Silva')
    await chooseRole('Administrador')
    await clickButton('Salvar')
    await screen.findByText('João Silva')
    expect(update).toHaveBeenCalledExactlyOnceWith({
      name: 'João Silva',
      username: 'joao',
      role: 'ADMIN',
    })
  })

  it('redefine a senha enviando só a senha', async () => {
    const update = vi.fn(() => json(joao))
    await openPage([conceicao, joao], { 'PUT /users/u2': update })
    await chooseAction('João', 'Redefinir senha')
    await fill('Nova senha', '12345')
    await clickButton('Redefinir senha')
    await screen.findByText('Use ao menos 6 caracteres')
    expect(update).not.toHaveBeenCalled()

    await fill('Nova senha', 'nova123')
    await clickButton('Redefinir senha')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(update).toHaveBeenCalledExactlyOnceWith({ password: 'nova123' })
  })

  it('exclui depois da confirmação', async () => {
    const users = [conceicao, joao]
    await openPage(users, {
      'DELETE /users/u2': () => {
        users.pop()
        return new Response(null, { status: 204 })
      },
    })
    await chooseAction('João', 'Excluir')
    await clickButton('Excluir')
    await waitFor(() => expect(screen.queryByText('João')).toBeNull())
  })
})

it('a conta inicial não pode ser rebaixada nem excluída por outro admin', async () => {
  await openPage([conceicao, { ...joao, role: 'ADMIN', isInitial: true }])
  screen.getByText('joao · conta inicial')
  expect(await actionsOf('João')).toEqual(['Editar', 'Redefinir senha'])

  await chooseAction('João', 'Editar')
  screen.getByText('A conta inicial é sempre administradora.')
  expect(screen.getByRole<HTMLButtonElement>('combobox').disabled).toBe(true)
})
