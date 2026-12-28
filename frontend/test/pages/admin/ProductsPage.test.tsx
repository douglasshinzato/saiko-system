import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ProductsPage from '@/pages/admin/ProductsPage'
import type { Product } from '@/types/api'
import { json, mockApi } from '../../helpers/api'
import { admin, employee, saveSession } from '../../helpers/auth'
import { product } from '../../helpers/catalog'
import { chooseAction, clickButton, fill, renderPage } from '../../helpers/page'

const toastError = vi.spyOn(toast, 'error')
beforeEach(() => toastError.mockClear())

const chinu = product()
const noDiscounts = { debitDiscount: 0, pixDiscount: 0, cashDiscount: 0 }
const vara = product({ id: 'p2', brand: 'Daiwa', name: 'Vara Laguna', category: 'Vara' })

// Página de 2 itens, para testar a paginação com poucos produtos
function listProducts(products: Product[], query: URLSearchParams) {
  const search = query.get('search')!
  const page = Number(query.get('page'))
  const found = products.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
  return json({
    products: found.slice((page - 1) * 2, page * 2),
    total: found.length,
    totalPages: Math.ceil(found.length / 2),
  })
}

function openPage(
  products: Product[],
  handlers: Parameters<typeof mockApi>[0] = {},
  currentUser = admin,
  path = '/admin/products',
) {
  saveSession(currentUser)
  const fetchMock = mockApi({
    'GET /auth/me': () => json(currentUser),
    'GET /products/categories': () => json(['Anzol', 'Vara']),
    'GET /products': (_body, query) => listProducts(products, query!),
    ...handlers,
  })
  renderPage(path, { '/admin/products': <ProductsPage /> })
  return fetchMock
}

async function chooseCategory(name: string) {
  await userEvent.click(screen.getByRole('combobox', { name: 'Categoria' }))
  await userEvent.click(await screen.findByRole('option', { name }))
}

const search = (text: string) => userEvent.type(screen.getByLabelText('Buscar produto'), text)

describe('lista e busca', () => {
  it('avisa quando não há produtos', async () => {
    openPage([])
    await screen.findByText('Nenhum produto cadastrado ainda.')
  })

  it('busca no servidor uma vez, depois da pausa na digitação', async () => {
    const fetchMock = openPage([chinu, vara])
    await screen.findByText('Chinu Sure')
    await search(' laguna ')
    await waitFor(() => expect(screen.queryByText('Chinu Sure')).toBeNull())
    screen.getByText('Vara Laguna')
    const lists = fetchMock.mock.calls.map(([url]) => String(url)).filter((u) => u.includes('?'))
    expect(lists).toEqual([
      'http://api.test/products?page=1&search=',
      'http://api.test/products?page=1&search=laguna',
    ])
  })

  it('avisa quando a busca não encontra nada', async () => {
    openPage([chinu])
    await screen.findByText('Chinu Sure')
    await search('molinete')
    await screen.findByText('Nenhum produto encontrado.')
  })
})

it('o menu do produto leva à página dele', async () => {
  openPage([chinu])
  await clickButton('Ações de Chinu Sure')
  const link = await screen.findByRole('menuitem', { name: 'Ver produto' })
  expect(link.getAttribute('href')).toBe('/admin/products/p1/skus')
})

describe('paginação', () => {
  const carretel = product({ id: 'p3', name: 'Carretel' })

  it('avança e volta', async () => {
    openPage([chinu, vara, carretel])
    await screen.findByText('Página 1 de 2 · 3 produtos')
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Página anterior' }).disabled,
    ).toBe(true)

    await clickButton('Próxima página')
    await screen.findByText('Carretel')
    expect(screen.queryByText('Chinu Sure')).toBeNull()
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Próxima página' }).disabled).toBe(
      true,
    )

    await clickButton('Página anterior')
    await screen.findByText('Chinu Sure')
  })

  it('não aparece quando tudo cabe em uma página', async () => {
    openPage([chinu, vara])
    await screen.findByText('Chinu Sure')
    expect(screen.queryByRole('button', { name: 'Próxima página' })).toBeNull()
  })

  it('buscar volta para a primeira página', async () => {
    openPage([chinu, vara, carretel], {}, admin, '/admin/products?page=2')
    await screen.findByText('Carretel')
    await search('chinu')
    await screen.findByText('Chinu Sure')
  })

  it('abre na página e na busca que estão na URL', async () => {
    openPage([chinu, vara, carretel], {}, admin, '/admin/products?search=r&page=2')
    await screen.findByText('Carretel')
    expect(screen.getByLabelText<HTMLInputElement>('Buscar produto').value).toBe('r')
  })

  it('excluir o único produto da última página mostra a página anterior', async () => {
    const products = [chinu, vara, carretel]
    openPage(
      products,
      {
        'DELETE /products/p3': () => {
          products.pop()
          return new Response(null, { status: 204 })
        },
      },
      admin,
      '/admin/products?page=2',
    )
    await chooseAction('Carretel', 'Excluir')
    await clickButton('Excluir')
    await screen.findByText('Chinu Sure')
  })

  it('criar um produto mostra a primeira página, sem a busca', async () => {
    const products = [chinu, vara, carretel]
    openPage(
      products,
      {
        'POST /products': () => {
          const created = product({ id: 'p4', name: 'Molinete' })
          products.unshift(created)
          return json(created, 201)
        },
      },
      admin,
      '/admin/products?search=r&page=2',
    )
    await screen.findByText('Carretel')
    await clickButton('Novo Produto')
    await fill('Marca', 'Daiwa')
    await fill('Nome', 'Molinete')
    await chooseCategory('Vara')
    await clickButton('Salvar')
    await screen.findByText('Página 1 de 2 · 4 produtos')
    expect(screen.getByLabelText<HTMLInputElement>('Buscar produto').value).toBe('')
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
    await chooseCategory('Vara')
    await clickButton('Salvar')

    await screen.findByText('Vara Laguna')
    expect(create).toHaveBeenCalledExactlyOnceWith({
      brand: 'Daiwa',
      name: 'Vara Laguna',
      category: 'Vara',
      ...noDiscounts,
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
    await chooseCategory('Nova categoria…')
    for (const label of ['Marca', 'Nome', 'Nome da nova categoria']) await fill(label, text)
    await clickButton('Salvar')

    expect(await screen.findAllByText('Obrigatório')).toHaveLength(3)
    expect(create).not.toHaveBeenCalled()
  })

  it('cria uma categoria durante o cadastro, e ela aparece no próximo', async () => {
    const categories = ['Anzol']
    const create = vi.fn(() => {
      categories.push('Isca')
      return json(vara, 201)
    })
    openPage([], {
      'GET /products/categories': () => json(categories),
      'POST /products': create,
    })
    await clickButton('Novo Produto')
    await fill('Marca', 'Daiwa')
    await fill('Nome', 'Minhoca')
    await chooseCategory('Nova categoria…')
    await fill('Nome da nova categoria', ' Isca ')
    await clickButton('Salvar')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(create).toHaveBeenCalledExactlyOnceWith({
      brand: 'Daiwa',
      name: 'Minhoca',
      category: 'Isca',
      ...noDiscounts,
    })

    await clickButton('Novo Produto')
    await chooseCategory('Isca')
  })

  it('exige a escolha de uma categoria', async () => {
    const create = vi.fn(() => json(vara, 201))
    openPage([], { 'POST /products': create })
    await clickButton('Novo Produto')
    await fill('Marca', 'Daiwa')
    await fill('Nome', 'Vara')
    await clickButton('Salvar')
    await screen.findByText('Obrigatório')
    expect(create).not.toHaveBeenCalled()
  })

  it('edita a partir dos dados atuais', async () => {
    const products = [chinu]
    const update = vi.fn(() => {
      products[0] = { ...chinu, name: 'Chinu Kai' }
      return json(products[0])
    })
    openPage(products, { 'PUT /products/p1': update })
    await chooseAction('Chinu Sure', 'Editar')
    await fill('Nome', 'Chinu Kai')
    await clickButton('Salvar')

    await screen.findByText('Chinu Kai')
    expect(update).toHaveBeenCalledExactlyOnceWith({
      brand: 'Shimano',
      name: 'Chinu Kai',
      category: 'Anzol',
      ...noDiscounts,
    })
  })

  it('cadastra um desconto para cada forma de pagamento', async () => {
    const create = vi.fn(() => json(vara, 201))
    openPage([], { 'POST /products': create })
    await clickButton('Novo Produto')
    await fill('Marca', 'Daiwa')
    await fill('Nome', 'Vara Laguna')
    await chooseCategory('Vara')
    await fill('Débito', '5')
    await fill('Pix', '7,5')
    await fill('Dinheiro', '10.25')
    await clickButton('Salvar')

    await waitFor(() =>
      expect(create).toHaveBeenCalledExactlyOnceWith({
        brand: 'Daiwa',
        name: 'Vara Laguna',
        category: 'Vara',
        debitDiscount: 5,
        pixDiscount: 7.5,
        cashDiscount: 10.25,
      }),
    )
  })

  it.each(['100', '-5', '5,555', 'abc'])('recusa o desconto "%s"', async (discount) => {
    const update = vi.fn(() => json(chinu))
    openPage([chinu], { 'PUT /products/p1': update })
    await chooseAction('Chinu Sure', 'Editar')
    await fill('Pix', discount)
    await clickButton('Salvar')
    await screen.findByText('Inválido (ex: 5 ou 7,5)')
    expect(update).not.toHaveBeenCalled()
  })

  it('se a API recusar, mostra o motivo e mantém o formulário aberto', async () => {
    openPage([chinu], {
      'PUT /products/p1': () => json({ message: 'Produto não encontrado.' }, 404),
    })
    await chooseAction('Chinu Sure', 'Editar')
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
    await chooseAction('Chinu Sure', 'Excluir')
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
    await chooseAction('Chinu Sure', 'Excluir')
    await clickButton('Cancelar')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(remove).not.toHaveBeenCalled()
  })
})

it('colaborador consulta e busca, sem criar, editar ou excluir', async () => {
  openPage([chinu, vara], {}, employee)
  await screen.findByText('Chinu Sure')
  await search('laguna')
  await waitFor(() => expect(screen.queryByText('Chinu Sure')).toBeNull())
  expect(screen.getByRole('link').getAttribute('href')).toBe('/admin/products/p2/skus')
  expect(screen.queryByRole('button')).toBeNull()
})
