import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import LabelOrdersPage from '@/pages/LabelOrdersPage'
import type { LabelOrder } from '@/types/api'
import { json, mockApi } from '../helpers/api'
import { type TestUser, admin, employee, saveSession } from '../helpers/auth'
import { product, sku } from '../helpers/catalog'
import { clickButton, fill, renderPage } from '../helpers/page'

const toastError = vi.spyOn(toast, 'error')
const toastSuccess = vi.spyOn(toast, 'success')
beforeEach(() => toastError.mockClear())

const order = (data: Partial<LabelOrder> = {}): LabelOrder => ({
  id: 'o1',
  skuId: null,
  productName: 'Chinu Sure #7',
  details: 'Azul',
  price: '100',
  newPrice: null,
  quantity: 4,
  status: 'PENDING',
  notes: '',
  userId: employee.id,
  requestedBy: employee.name,
  createdAt: '2026-01-15T12:00:00.000Z',
  printedAt: null,
  closedAt: null,
  ...data,
})

const catalogSku = (price: string, debitDiscount = '0') => ({ price, product: { debitDiscount } })

function openPage(
  user: TestUser,
  orders: LabelOrder[],
  handlers: Parameters<typeof mockApi>[0] = {},
  path = '/label-orders',
) {
  saveSession(user)
  const queries: string[] = []
  mockApi({
    'GET /auth/me': () => json(user),
    'GET /label-orders': (_body, query) => {
      queries.push(query!.toString())
      const status = query!.get('status')
      const found = orders.filter((o) => !status || o.status === status)
      return json({ orders: found, total: found.length, totalPages: 1 })
    },
    ...handlers,
  })
  renderPage(path, { '/label-orders': <LabelOrdersPage /> })
  return queries
}

const buttonNames = () => screen.getAllByRole('button').map((button) => button.textContent)
const choose = async (label: string, option: string) => {
  await userEvent.click(screen.getByRole('combobox', { name: label }))
  await userEvent.click(await screen.findByRole('option', { name: option }))
}

describe('lista', () => {
  it('o administrador começa pelos pendentes', async () => {
    const done = order({ id: 'o2', productName: 'Vara', status: 'COMPLETED' })
    openPage(admin, [order(), done])
    await screen.findByText('Chinu Sure #7')
    expect(screen.queryByText('Vara')).toBeNull()
  })

  it('o colaborador vê todos os seus pedidos, com o status', async () => {
    const queries = openPage(employee, [
      order(),
      order({ id: 'o2', status: 'COMPLETED', notes: 'Na gaveta' }),
      order({ id: 'o3', status: 'CANCELLED' }),
    ])
    await screen.findByText('Pendente')
    screen.getByText('Concluído')
    screen.getByText('Cancelado')
    screen.getByText('Observações: Na gaveta')
    expect(queries).toEqual(['page=1&search='])
  })

  it('filtra pelo status', async () => {
    const queries = openPage(admin, [order({ status: 'COMPLETED' })])
    await screen.findByText('Nenhum pedido encontrado.')
    await choose('Status', 'Concluídos')
    await screen.findByText('Chinu Sure #7')
    await choose('Status', 'Todos')
    await waitFor(() => expect(queries.at(-1)).toBe('page=1&search='))
    expect(queries).toContain('page=1&search=&status=COMPLETED')
  })

  it('mostra o erro da API', async () => {
    openPage(admin, [], { 'GET /label-orders': () => json({ message: 'Sem acesso.' }, 403) })
    await screen.findByText('Sem acesso.')
  })
})

describe('ações disponíveis', () => {
  it.each([
    ['colaborador, no próprio pedido', employee, order(), ['Editar', 'Cancelar']],
    ['administrador, no pedido de outra pessoa', admin, order(), ['Concluir', 'Cancelar']],
    [
      'administrador, no próprio pedido',
      admin,
      order({ userId: admin.id }),
      ['Concluir', 'Editar', 'Cancelar'],
    ],
    ['colaborador, em um pedido encerrado', employee, order({ status: 'COMPLETED' }), ['Refazer']],
  ])('%s', async (_case, user, data, actions) => {
    openPage(user, [data], {}, '/label-orders?status=ALL')
    await screen.findByText('Chinu Sure #7')
    await waitFor(() =>
      expect(buttonNames().map((name) => name?.trim())).toEqual(['Novo pedido', ...actions]),
    )
  })
})

describe('em telas largas', () => {
  beforeEach(() => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        Object.assign(new EventTarget(), { matches: true, media: query }) as MediaQueryList,
    )
    return () => vi.mocked(window.matchMedia).mockRestore()
  })

  it('mostra os pedidos em tabela, com o preço anterior e o reajustado', async () => {
    openPage(admin, [order({ newPrice: '120', notes: 'Na gaveta' })])
    const row = await screen.findByRole('row', { name: /Chinu Sure #7/ })
    expect(row.textContent).toMatch(/Azul.*Na gaveta.*R\$\s100,00R\$\s120,00.*João.*Pendente/)
  })

  it.each([
    ['administrador, no pedido de outra pessoa', admin, order(), 'Concluir', ['Cancelar']],
    [
      'administrador, no próprio pedido',
      admin,
      order({ userId: admin.id }),
      'Concluir',
      ['Editar', 'Cancelar'],
    ],
    ['colaborador, no próprio pedido', employee, order(), null, ['Editar', 'Cancelar']],
    [
      'colaborador, em um pedido encerrado',
      employee,
      order({ status: 'COMPLETED' }),
      'Refazer',
      null,
    ],
  ])('ações: %s', async (_case, user, data, button, menu) => {
    openPage(user, [data], {}, '/label-orders?status=ALL')
    const row = within(await screen.findByRole('row', { name: /Chinu Sure #7/ }))
    const buttons = row.getAllByRole('button').map((b) => b.textContent)
    expect(buttons.filter(Boolean)).toEqual(button ? [button] : [])
    expect(buttons.includes('')).toBe(!!menu) // o "…" só tem ícone
    if (!menu) return
    await clickButton('Ações do pedido de Chinu Sure #7')
    const actions = screen.getAllByRole('menuitem').map((item) => item.textContent?.trim())
    expect(actions).toEqual(menu)
  })

  it('cancela pelo menu, depois da confirmação', async () => {
    const cancel = vi.fn(() => json(order({ status: 'CANCELLED' })))
    openPage(employee, [order()], { 'POST /label-orders/o1/cancel': cancel })
    await clickButton('Ações do pedido de Chinu Sure #7')
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Cancelar' }))
    expect(cancel).not.toHaveBeenCalled()
    await clickButton('Cancelar pedido')
    await waitFor(() => expect(cancel).toHaveBeenCalledOnce())
  })
})

describe('formulário', () => {
  it('envia um pedido novo', async () => {
    const create = vi.fn((_body: unknown) => json(order(), 201))
    openPage(employee, [], { 'POST /label-orders': create })
    await clickButton('Novo pedido')
    await fill('Nome do produto', ' Vara ')
    await fill('Preço atual (R$)', '37,90')
    await fill('Etiquetas', '6')
    await choose('Precisa de reajuste?', 'Sim, aumentar 20%')
    await clickButton('Enviar pedido')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(create.mock.calls[0]![0]).toEqual({
      skuId: null,
      productName: 'Vara',
      details: '',
      price: 37.9,
      needsPriceUpdate: true,
      quantity: 6,
    })
  })

  it('exige nome, preço, resposta sobre o reajuste e quantidade válida', async () => {
    openPage(employee, [])
    await clickButton('Novo pedido')
    await fill('Etiquetas', '1001')
    await clickButton('Enviar pedido')
    await screen.findByText('Obrigatório')
    screen.getByText('Preço inválido (ex: 29,90)')
    screen.getByText('Escolha uma opção')
    screen.getByText('Quantidade de 1 a 1.000')
  })

  it('edita com os dados atuais preenchidos', async () => {
    const update = vi.fn((_body: unknown) => json(order()))
    openPage(employee, [order({ price: '29.9', newPrice: '35.88' })], {
      'PUT /label-orders/o1': update,
    })
    await clickButton('Editar')
    await fill('Etiquetas', '9')
    await clickButton('Salvar')
    await waitFor(() => expect(update).toHaveBeenCalled())
    expect(update.mock.calls[0]![0]).toEqual({
      skuId: null,
      productName: 'Chinu Sure #7',
      details: 'Azul',
      price: 29.9,
      needsPriceUpdate: true,
      quantity: 9,
    })
  })

  it('refazer cria outro pedido', async () => {
    const create = vi.fn((_body: unknown) => json(order(), 201))
    openPage(employee, [order({ status: 'COMPLETED' })], { 'POST /label-orders': create })
    await clickButton('Refazer')
    await clickButton('Enviar pedido')
    await waitFor(() => expect(create).toHaveBeenCalled())
    expect(create.mock.calls[0]![0]).toMatchObject({ price: 100, needsPriceUpdate: false })
  })
})

describe('concluir e cancelar', () => {
  it('mostra os três preços a partir do valor reajustado e conclui com as observações', async () => {
    const complete = vi.fn((_body: unknown) => json(order({ status: 'COMPLETED' })))
    openPage(admin, [order({ newPrice: '120' })], { 'POST /label-orders/o1/complete': complete })
    await clickButton('Concluir')
    const dialog = within(await screen.findByRole('dialog'))
    dialog.getByText('4 etiquetas (2 fileiras) · João')
    dialog.getByText(/150,00/)
    dialog.getByText(/127,50/)
    await fill('Observações (opcional)', 'Na gaveta')
    await clickButton('Marcar como concluído')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(complete.mock.calls[0]![0]).toEqual({ notes: 'Na gaveta' })
  })

  it('copia o nome em maiúsculas', async () => {
    const user = userEvent.setup()
    openPage(admin, [order()])
    await user.click(await screen.findByRole('button', { name: 'Concluir' }))
    await user.click(screen.getByRole('button', { name: 'Copiar nome em maiúsculas' }))
    expect(await navigator.clipboard.readText()).toBe('CHINU SURE #7')
  })

  it('cancela depois da confirmação e, se alguém já encerrou o pedido, atualiza a lista', async () => {
    const cancel = vi.fn(() => json({ message: 'Este pedido já foi concluído ou cancelado.' }, 409))
    const queries = openPage(employee, [order()], { 'POST /label-orders/o1/cancel': cancel })
    await clickButton('Cancelar')
    expect(cancel).not.toHaveBeenCalled()
    const before = queries.length
    await clickButton('Cancelar pedido')
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith('Este pedido já foi concluído ou cancelado.'),
    )
    await waitFor(() => expect(queries.length).toBeGreaterThan(before))
  })
})

describe('imprimir', () => {
  const printButton = () =>
    screen.findByRole<HTMLButtonElement>('button', { name: 'Imprimir etiquetas' })

  it('encurta o nome só na etiqueta e mantém o pedido aberto para conferir', async () => {
    const print = vi.fn((_body: unknown) => new Response(null, { status: 204 }))
    openPage(admin, [order({ productName: 'Linha Trançada Marine Sports 0,20mm' })], {
      'POST /label-orders/o1/print': print,
    })
    await clickButton('Concluir')
    expect((await printButton()).disabled).toBe(true)
    screen.getByText('Encurte o nome: tem 35 letras e cabem 20.')

    await fill('Nome na etiqueta', 'Trançada 0,20mm')
    screen.getByText(/Sai como “TRANCADA 0,20MM”/)
    await clickButton('Imprimir etiquetas')
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith('Etiquetas enviadas para a impressora!'),
    )
    expect(print.mock.calls[0]![0]).toEqual({ labelName: 'TRANCADA 0,20MM' })
    screen.getByRole('dialog')
    screen.getByText(/As etiquetas saíram certas\?/)
    screen.getByRole('button', { name: 'Sim, concluir pedido' })
  })

  it('avisa que o pedido já foi impresso antes de imprimir de novo', async () => {
    openPage(admin, [order({ printedAt: '2026-01-15T12:00:00.000Z' })])
    await screen.findByText(/^Impresso em/)
    await clickButton('Concluir')
    await screen.findByText(/já foram impressas em/)
    screen.getByRole('button', { name: 'Imprimir de novo' })
  })

  it('mostra o erro da impressora e permite tentar de novo', async () => {
    openPage(admin, [order()], {
      'POST /label-orders/o1/print': () => json({ message: 'Impressora desligada.' }, 502),
    })
    await clickButton('Concluir')
    await clickButton('Imprimir etiquetas')
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Impressora desligada.'))
    await waitFor(async () => expect((await printButton()).disabled).toBe(false))
  })
})

describe('pedido de um SKU', () => {
  const linked = (data: Partial<LabelOrder> = {}) =>
    order({ skuId: 's1', sku: catalogSku('100'), ...data })
  const catalog = { 'GET /skus/s1': () => json(sku({ price: '120', product: product() })) }

  it('refazer usa o preço atual do catálogo e pergunta de novo sobre o reajuste', async () => {
    const create = vi.fn((_body: unknown) => json(order(), 201))
    openPage(employee, [linked({ status: 'COMPLETED', newPrice: '120' })], {
      ...catalog,
      'POST /label-orders': create,
    })
    await clickButton('Refazer')
    await screen.findByText(/Preço atual: R\$\s120,00/)
    expect(screen.queryByLabelText('Nome do produto')).toBeNull()
    await clickButton('Enviar pedido')
    await screen.findByText('Escolha uma opção')
    expect(create).not.toHaveBeenCalled()

    await choose('Precisa de reajuste?', 'Não, manter o preço atual')
    await clickButton('Enviar pedido')
    await waitFor(() => expect(create).toHaveBeenCalled())
    expect(create.mock.calls[0]![0]).toMatchObject({
      skuId: 's1',
      productName: 'Chinu Sure #7',
      price: 120,
      needsPriceUpdate: false,
    })
  })

  it('avisa que concluir muda o preço do catálogo', async () => {
    openPage(admin, [linked({ newPrice: '120' })])
    await clickButton('Concluir')
    await screen.findByText(/Ao concluir, este passa a ser o preço do produto no catálogo/)
  })

  it.each([
    ['mudou depois do pedido', '150', true],
    ['já é o reajustado', '120', false],
    ['é o do pedido', '100', false],
  ])('quando o preço do catálogo %s, bloqueia a conclusão: %s → %s', async (_c, price, blocked) => {
    openPage(admin, [linked({ newPrice: '120', sku: catalogSku(price) })])
    await clickButton('Concluir')
    const submit = await screen.findByRole<HTMLButtonElement>('button', {
      name: 'Marcar como concluído',
    })
    expect(submit.disabled).toBe(blocked)
    const print = screen.getByRole<HTMLButtonElement>('button', { name: 'Imprimir etiquetas' })
    expect(print.disabled).toBe(blocked)
    expect(screen.queryByText(/mudou para R\$\s150,00/) !== null).toBe(blocked)
  })
})

it('ao concluir, mostra o débito com o desconto atual do produto', async () => {
  openPage(admin, [order({ skuId: 's1', newPrice: '120', sku: catalogSku('100', '5') })])
  await clickButton('Concluir')
  const dialog = within(await screen.findByRole('dialog'))
  dialog.getByText(/150,00/)
  dialog.getByText(/127,50/)
  dialog.getByText(/114,00/)
})
