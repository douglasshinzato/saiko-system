import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ProductsPage from '@/pages/admin/ProductsPage'
import type { Product } from '@/types/api'
import { json, mockApi } from '../../helpers/api'
import { admin, employee, saveSession } from '../../helpers/auth'
import { product } from '../../helpers/catalog'
import { clickButton, fill, renderPage } from '../../helpers/page'

const toastError = vi.spyOn(toast, 'error')
beforeEach(() => toastError.mockClear())

const chinu = product()
const vara = product({ id: 'p2', brand: 'Daiwa', name: 'Vara Laguna', category: 'Vara' })

function openPage(
  products: Product[],
  handlers: Parameters<typeof mockApi>[0] = {},
  currentUser = admin,
) {
  saveSession(currentUser)
  mockApi({
    'GET /auth/me': () => json(currentUser),
    'GET /products': () => json(products),
    ...handlers,
  })
  renderPage('/admin/products', { '/admin/products': <ProductsPage /> })
}

const search = (text: string) =>
  userEvent.type(screen.getByPlaceholderText('Buscar produto...'), text)

describe('lista e busca', () => {
  it('avisa quando não há produtos', async () => {
    openPage([])
    await screen.findByText('Nenhum produto cadastrado ainda.')
  })

  it.each([
    ['nome', 'laguna'],
    ['marca', 'DAIWA'],
    ['categoria', 'vara'],
    ['texto com espaços em volta', ' laguna '],
  ])('busca por %s', async (_case, text) => {
    openPage([chinu, vara])
    await screen.findByText('Chinu Sure')
    await search(text)
    screen.getByText('Vara Laguna')
    expect(screen.queryByText('Chinu Sure')).toBeNull()
  })

  it('avisa quando a busca não encontra nada', async () => {
    openPage([chinu])
    await screen.findByText('Chinu Sure')
    await search('molinete')
    screen.getByText('Nenhum produto encontrado.')
  })
})

describe('cadastro e edição', () => {
  it('cria o produto e atualiza a lista', async () => {
    const products = [chinu]
    const create = vi.fn(() => {
      products.push(vara)
      return json(vara, 201)
    })
    openPage(products, { 'POST /products': create })
    await clickButton('Novo Produto')
    await fill('Marca', ' Daiwa ')
    await fill('Nome', 'Vara Laguna')
    await fill('Categoria', 'Vara')
    await clickButton('Salvar')

    await screen.findByText('Vara Laguna')
    expect(create).toHaveBeenCalledExactlyOnceWith({
      brand: 'Daiwa',
      name: 'Vara Laguna',
      category: 'Vara',
    })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it.each([
    ['vazios', ''],
    ['só com espaços', '   '],
  ])('não envia campos %s', async (_case, text) => {
    const create = vi.fn(() => json(vara, 201))
    openPage([], { 'POST /products': create })
    await clickButton('Novo Produto')
    for (const label of ['Marca', 'Nome', 'Categoria']) await fill(label, text)
    await clickButton('Salvar')

    expect(await screen.findAllByText('Obrigatório')).toHaveLength(3)
    expect(create).not.toHaveBeenCalled()
  })

  it('edita a partir dos dados atuais', async () => {
    const products = [chinu]
    const update = vi.fn(() => {
      products[0] = { ...chinu, name: 'Chinu Kai' }
      return json(products[0])
    })
    openPage(products, { 'PUT /products/p1': update })
    await clickButton('Editar Chinu Sure')
    await fill('Nome', 'Chinu Kai')
    await clickButton('Salvar')

    await screen.findByText('Chinu Kai')
    expect(update).toHaveBeenCalledExactlyOnceWith({
      brand: 'Shimano',
      name: 'Chinu Kai',
      category: 'Anzol',
    })
  })

  it('se a API recusar, mostra o motivo e mantém o formulário aberto', async () => {
    openPage([chinu], {
      'PUT /products/p1': () => json({ message: 'Produto não encontrado.' }, 404),
    })
    await clickButton('Editar Chinu Sure')
    await fill('Nome', 'Chinu Kai')
    await clickButton('Salvar')

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledExactlyOnceWith('Produto não encontrado.'),
    )
    expect(within(screen.getByRole('dialog')).getByLabelText<HTMLInputElement>('Nome').value).toBe(
      'Chinu Kai',
    )
  })
})

describe('exclusão', () => {
  it('avisa que os SKUs também serão excluídos, exclui e atualiza a lista', async () => {
    const products = [chinu, vara]
    openPage(products, {
      'DELETE /products/p1': () => {
        products.shift()
        return new Response(null, { status: 204 })
      },
    })
    await clickButton('Excluir Chinu Sure')
    expect(screen.getByRole('alertdialog').textContent).toContain(
      'todos os seus SKUs e códigos de barras',
    )
    await clickButton('Excluir')

    await waitFor(() => expect(screen.queryByText('Chinu Sure')).toBeNull())
    screen.getByText('Vara Laguna')
  })

  it('cancelar não exclui', async () => {
    const remove = vi.fn(() => new Response(null, { status: 204 }))
    openPage([chinu], { 'DELETE /products/p1': remove })
    await clickButton('Excluir Chinu Sure')
    await clickButton('Cancelar')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(remove).not.toHaveBeenCalled()
  })
})

it('colaborador consulta e busca, sem criar, editar ou excluir', async () => {
  openPage([chinu, vara], {}, employee)
  await screen.findByText('Chinu Sure')
  await search('laguna')
  expect(screen.getByRole('link').getAttribute('href')).toBe('/admin/products/p2/skus')
  expect(screen.getAllByRole('button').map((button) => button.title)).toEqual(['SKUs'])
})
