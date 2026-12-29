import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SkusPage from '@/pages/admin/SkusPage'
import type { Sku } from '@/types/api'
import { json, mockApi } from '../../helpers/api'
import { admin, employee, saveSession } from '../../helpers/auth'
import { barcode, product, sku } from '../../helpers/catalog'
import { chooseAction, clickButton, fill, renderPage } from '../../helpers/page'

const toastError = vi.spyOn(toast, 'error')
beforeEach(() => toastError.mockClear())

const noDiscounts = { debitDiscount: 0, pixDiscount: 0, cashDiscount: 0 }
const seven = sku({ barcodes: [barcode()] })
const eleven = sku({ id: 's2', sku: 'CS-11', description: '#11', price: '19.5' })

function openPage(skus: Sku[], handlers: Parameters<typeof mockApi>[0] = {}, currentUser = admin) {
  saveSession(currentUser)
  mockApi({
    'GET /auth/me': () => json(currentUser),
    'GET /products/p1': () => json(product()),
    'GET /skus/product/p1': () => json(skus),
    ...handlers,
  })
  renderPage('/admin/products/p1/skus', {
    '/admin/products': <p>Lista de produtos</p>,
    '/admin/products/:productId/skus': <SkusPage />,
  })
}

async function fillSku(price: string) {
  await clickButton('Novo SKU')
  await fill('Código SKU', 'CS-11')
  await fill('Descrição', '#11')
  await fill('Preço (R$)', price)
  await clickButton('Salvar')
}

const names = () => screen.getAllByRole('link', { name: /^#/ }).map((el) => el.textContent)

describe('lista', () => {
  it('mostra nome, código, preço e quantidade de códigos de barras', async () => {
    openPage([seven, eleven])
    await screen.findByRole('link', { name: '#7' })
    const rows = screen.getAllByRole('row').map((row) => row.textContent)
    expect(rows[1]).toMatch(/CS-7.*1R\$\s29,90/)
    expect(rows[2]).toMatch(/CS-11.*0R\$\s19,50/)
  })

  it('o nome leva aos valores e o menu leva aos códigos de barras', async () => {
    openPage([seven])
    const name = await screen.findByRole('link', { name: '#7' })
    expect(name.getAttribute('href')).toBe('/admin/skus/s1')
    await clickButton('Ações de CS-7')
    const barcodes = await screen.findByRole('menuitem', { name: 'Códigos de barras' })
    expect(barcodes.getAttribute('href')).toBe('/admin/skus/s1/barcodes')
  })

  it('avisa quando não há SKUs', async () => {
    openPage([])
    await screen.findByText('Nenhum SKU cadastrado ainda.')
  })

  it('ordena pelo critério escolhido e lembra a escolha', async () => {
    openPage([eleven, seven])
    await screen.findByRole('link', { name: '#7' })
    expect(names()).toEqual(['#7', '#11'])

    await clickButton(/Ordenar/)
    await userEvent.click(await screen.findByRole('menuitemradio', { name: 'Menor preço' }))

    expect(names()).toEqual(['#11', '#7'])
    expect(localStorage.getItem('saiko-sku-sort')).toBe('priceAsc')
  })
})

describe('cadastro e edição', () => {
  it.each([
    ['29,90', 29.9],
    ['29.9', 29.9],
    ['30', 30],
    [' 30 ', 30],
  ])('cria com o preço "%s"', async (text, price) => {
    const skus = [seven]
    const create = vi.fn(() => {
      skus.push(eleven)
      return json(eleven, 201)
    })
    openPage(skus, { 'POST /skus/product/p1': create })
    await fillSku(text)
    await screen.findByRole('link', { name: '#11' })
    expect(create).toHaveBeenCalledExactlyOnceWith({
      sku: 'CS-11',
      description: '#11',
      price,
      ...noDiscounts,
    })
  })

  it.each(['', 'abc', '-5', '29,999', '1.299,90', '0', '0,00', '1000000', '7891234567890'])(
    'recusa o preço "%s"',
    async (text) => {
      const create = vi.fn(() => json(eleven, 201))
      openPage([], { 'POST /skus/product/p1': create })
      await fillSku(text)
      await screen.findByText(/Preço inválido/)
      expect(create).not.toHaveBeenCalled()
    },
  )

  it('recusa a descrição só com espaços', async () => {
    const create = vi.fn(() => json(eleven, 201))
    openPage([], { 'POST /skus/product/p1': create })
    await clickButton('Novo SKU')
    await fill('Descrição', '  ')
    await fill('Preço (R$)', '10')
    await clickButton('Salvar')
    await screen.findByText('Obrigatório')
    expect(create).not.toHaveBeenCalled()
  })

  it('na edição, o código é obrigatório', async () => {
    const update = vi.fn(() => json(seven))
    openPage([seven], { 'PUT /skus/s1': update })
    await chooseAction('CS-7', 'Editar')
    await fill('Código SKU', '  ')
    await clickButton('Salvar')
    await screen.findByText('Obrigatório')
    expect(update).not.toHaveBeenCalled()
  })

  it('na edição, mostra o preço com vírgula e envia só o que foi preenchido', async () => {
    const skus = [seven]
    const update = vi.fn(() => {
      skus[0] = { ...seven, price: '35' }
      return json(skus[0])
    })
    openPage(skus, { 'PUT /skus/s1': update })
    await chooseAction('CS-7', 'Editar')
    expect(screen.getByLabelText<HTMLInputElement>('Preço (R$)').value).toBe('29,9')
    await fill('Preço (R$)', '35')
    await clickButton('Salvar')

    await screen.findByText(/R\$\s35,00/)
    expect(update).toHaveBeenCalledExactlyOnceWith({
      sku: 'CS-7',
      description: '#7',
      price: 35,
      ...noDiscounts,
    })
  })

  it('cadastra um desconto para cada forma de pagamento', async () => {
    const create = vi.fn(() => json(eleven, 201))
    openPage([], { 'POST /skus/product/p1': create })
    await clickButton('Novo SKU')
    await fill('Código SKU', 'CS-11')
    await fill('Descrição', '#11')
    await fill('Preço (R$)', '10')
    await fill('Débito', '5')
    await fill('Pix', '7,5')
    await fill('Dinheiro', '10.25')
    await clickButton('Salvar')
    await waitFor(() =>
      expect(create).toHaveBeenCalledExactlyOnceWith({
        sku: 'CS-11',
        description: '#11',
        price: 10,
        debitDiscount: 5,
        pixDiscount: 7.5,
        cashDiscount: 10.25,
      }),
    )
  })

  it('na edição, mostra os descontos atuais e muda um sem mexer nos outros', async () => {
    const update = vi.fn(() => json(seven))
    const discounts = { debitDiscount: '0', pixDiscount: '7.5', cashDiscount: '10' }
    openPage([{ ...seven, ...discounts }], { 'PUT /skus/s1': update })
    await chooseAction('CS-7', 'Editar')
    const value = (label: string) => screen.getByLabelText<HTMLInputElement>(label).value
    expect(['Débito', 'Pix', 'Dinheiro'].map(value)).toEqual(['', '7,5', '10'])
    await fill('Pix', '8')
    await clickButton('Salvar')
    await waitFor(() =>
      expect(update).toHaveBeenCalledExactlyOnceWith({
        sku: 'CS-7',
        description: '#7',
        price: 29.9,
        debitDiscount: 0,
        pixDiscount: 8,
        cashDiscount: 10,
      }),
    )
  })

  it.each(['100', '-5', '5,555', 'abc'])('recusa o desconto "%s"', async (discount) => {
    const update = vi.fn(() => json(seven))
    openPage([seven], { 'PUT /skus/s1': update })
    await chooseAction('CS-7', 'Editar')
    await fill('Pix', discount)
    await clickButton('Salvar')
    await screen.findByText('Inválido (ex: 5 ou 7,5)')
    expect(update).not.toHaveBeenCalled()
  })

  it('código repetido mostra o motivo e mantém o formulário aberto', async () => {
    const message = 'O código "CS-11" já está em uso no SKU Chinu Sure #11.'
    openPage([seven], { 'POST /skus/product/p1': () => json({ message }, 409) })
    await fillSku('10')
    await waitFor(() => expect(toastError).toHaveBeenCalledExactlyOnceWith(message))
    expect(screen.getByLabelText<HTMLInputElement>('Código SKU').value).toBe('CS-11')
  })
})

describe('código automático', () => {
  const code = () => screen.getByLabelText<HTMLInputElement>('Código SKU').value
  const openForm = async () => {
    const suggest = vi.fn((_body: unknown, query?: URLSearchParams) =>
      json({ sku: `MAR-CS-${query?.get('description')?.replace('#', '')}` }),
    )
    const create = vi.fn(() => json(eleven, 201))
    openPage([seven], {
      'GET /skus/product/p1/suggested-code': suggest,
      'POST /skus/product/p1': create,
    })
    await clickButton('Novo SKU')
    return { suggest, create }
  }

  it('preenche o campo e acompanha a descrição', async () => {
    const { suggest } = await openForm()
    await fill('Descrição', '#11')
    await waitFor(() => expect(code()).toBe('MAR-CS-11'))
    expect(suggest).toHaveBeenCalledOnce() // só depois da pausa na digitação

    await fill('Descrição', '#12')
    await waitFor(() => expect(code()).toBe('MAR-CS-12'))
    await fill('Descrição', '')
    await waitFor(() => expect(code()).toBe(''))
  })

  it('sem alteração no campo, deixa a API gerar o código', async () => {
    const { create } = await openForm()
    await fill('Descrição', '#11')
    await waitFor(() => expect(code()).toBe('MAR-CS-11'))
    await fill('Preço (R$)', '10')
    await clickButton('Salvar')
    await waitFor(() =>
      expect(create).toHaveBeenCalledExactlyOnceWith({
        description: '#11',
        price: 10,
        ...noDiscounts,
      }),
    )
  })

  it('não substitui o código digitado', async () => {
    const { create } = await openForm()
    await fill('Descrição', '#11')
    await waitFor(() => expect(code()).toBe('MAR-CS-11'))
    await fill('Código SKU', 'MEU')
    await fill('Descrição', '#12')
    await fill('Preço (R$)', '10')
    await clickButton('Salvar')
    await waitFor(() =>
      expect(create).toHaveBeenCalledExactlyOnceWith({
        sku: 'MEU',
        description: '#12',
        price: 10,
        ...noDiscounts,
      }),
    )
  })

  it('não mexe no código ao editar um SKU', async () => {
    const { suggest } = await openForm()
    await userEvent.keyboard('{Escape}')
    await chooseAction('CS-7', 'Editar')
    await fill('Descrição', '#8')
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(code()).toBe('CS-7')
    expect(suggest).not.toHaveBeenCalled()
  })
})

describe('exclusão', () => {
  const removeFrom = (skus: Sku[]) => () => {
    skus.shift()
    return new Response(null, { status: 204 })
  }

  it('exclui um de vários SKUs e continua na tela', async () => {
    const skus = [seven, eleven]
    openPage(skus, { 'DELETE /skus/s1': removeFrom(skus) })
    await chooseAction('CS-7', 'Excluir')
    expect(screen.getByRole('alertdialog').textContent).not.toContain('produto pai')
    await clickButton('Excluir')
    await waitFor(() => expect(screen.queryByRole('link', { name: '#7' })).toBeNull())
    screen.getByRole('link', { name: '#11' })
  })

  it('ao excluir o último, avisa que o produto também sai e volta para a lista de produtos', async () => {
    const skus = [seven]
    openPage(skus, { 'DELETE /skus/s1': removeFrom(skus) })
    await chooseAction('CS-7', 'Excluir')
    expect(screen.getByRole('alertdialog').textContent).toContain(
      'o produto pai também será excluído',
    )
    await clickButton('Excluir')
    await screen.findByText('Lista de produtos')
  })

  it('se a exclusão do último falhar, continua na tela', async () => {
    openPage([seven], { 'DELETE /skus/s1': () => json({ message: 'Erro interno' }, 500) })
    await chooseAction('CS-7', 'Excluir')
    await clickButton('Excluir')
    await waitFor(() => expect(toastError).toHaveBeenCalledExactlyOnceWith('Erro interno'))
    screen.getByRole('link', { name: '#7' })
  })
})

describe('histórico de preço', () => {
  it('mostra os preços, a data e quem alterou', async () => {
    openPage([seven], {
      'GET /skus/s1/price-history': () =>
        json([
          {
            id: 'c1',
            oldPrice: '25',
            newPrice: '29.9',
            changedBy: 'Conceição',
            createdAt: '2026-01-15T12:00:00.000Z',
          },
        ]),
    })
    await chooseAction('CS-7', 'Histórico de preço')
    await screen.findByText(/R\$\s25,00/)
    screen.getByText(/15\/01\/2026.*Conceição/)
    screen.getByText(/Chinu Sure #7 · preço atual R\$\s29,90/)
  })

  it('avisa quando o preço nunca mudou', async () => {
    openPage([seven], { 'GET /skus/s1/price-history': () => json([]) })
    await chooseAction('CS-7', 'Histórico de preço')
    await screen.findByText('Nenhuma mudança de preço registrada.')
  })
})

it('edita o produto sem sair da página', async () => {
  let current = product()
  const update = vi.fn(() => {
    current = product({ name: 'Chinu Kai' })
    return json(current)
  })
  openPage([seven], { 'GET /products/p1': () => json(current), 'PUT /products/p1': update })
  await clickButton('Editar produto')
  await fill('Nome', 'Chinu Kai')
  await clickButton('Salvar')

  await screen.findByRole('heading', { name: 'Chinu Kai' })
  expect(update).toHaveBeenCalledExactlyOnceWith({
    brand: 'Shimano',
    name: 'Chinu Kai',
    category: 'Anzol',
  })
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('colaborador vê preços e ordena, sem criar, editar ou excluir', async () => {
  openPage([seven], {}, employee)
  await screen.findByText(/R\$\s29,90/)
  screen.getByRole('button', { name: /Ordenar/ })
  expect(screen.queryByRole('button', { name: /Novo|Editar/ })).toBeNull()
  await clickButton('Ações de CS-7')
  const actions = screen.getAllByRole('menuitem').map((item) => item.textContent?.trim())
  expect(actions).toEqual(['Pedir etiqueta', 'Códigos de barras'])
})
