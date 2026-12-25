import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import BarcodesPage from '@/pages/admin/BarcodesPage'
import SkusPage from '@/pages/admin/SkusPage'
import type { Barcode } from '@/types/api'
import { json, mockApi } from '../../helpers/api'
import { admin, employee, saveSession } from '../../helpers/auth'
import { camera } from '../../helpers/camera'
import { barcode, product, sku } from '../../helpers/catalog'
import { clickButton, fill, renderPage } from '../../helpers/page'

vi.mock('html5-qrcode', () => import('../../helpers/camera'))

const toastError = vi.spyOn(toast, 'error')
beforeEach(() => {
  toastError.mockClear()
  camera.reset()
})

function openPage(
  barcodes: Barcode[],
  handlers: Parameters<typeof mockApi>[0] = {},
  path = '/admin/skus/s1/barcodes',
  currentUser = admin,
) {
  saveSession(currentUser)
  mockApi({
    'GET /auth/me': () => json(currentUser),
    'GET /skus/s1': () => json(sku({ product: product() })),
    'GET /barcodes/sku/s1': () => json(barcodes),
    'GET /products/p1': () => json(product()),
    'GET /skus/product/p1': () => json([sku({ barcodes })]),
    ...handlers,
  })
  renderPage(path, {
    '/admin/skus/:skuId/barcodes': <BarcodesPage />,
    '/admin/products/:productId/skus': <SkusPage />,
  })
}

const field = () => screen.getByLabelText<HTMLInputElement>('Código de Barras')

describe('lista', () => {
  it('mostra o SKU e os seus códigos', async () => {
    openPage([barcode()])
    await screen.findByText('Chinu Sure #7')
    await screen.findByText('789')
    screen.getByText('15/01/2026')
  })

  it('ordena pelo critério escolhido e lembra a escolha', async () => {
    openPage([
      barcode({ id: 'b1', barcode: '222', createdAt: '2026-01-15T12:00:00.000Z' }),
      barcode({ id: 'b2', barcode: '111', createdAt: '2026-01-16T12:00:00.000Z' }),
      barcode({ id: 'b3', barcode: '333', createdAt: '2026-01-17T12:00:00.000Z' }),
    ])
    await screen.findByText('111')
    const codes = () => screen.getAllByText(/^\d{3}$/).map((el) => el.textContent)
    expect(codes()).toEqual(['333', '111', '222'])

    await clickButton(/Ordenar/)
    await userEvent.click(await screen.findByRole('menuitemradio', { name: 'Ordem alfabética' }))

    expect(codes()).toEqual(['111', '222', '333'])
    expect(localStorage.getItem('saiko-barcode-sort')).toBe('code')
  })

  it('avisa quando não há códigos', async () => {
    openPage([])
    await screen.findByText('Nenhum código cadastrado ainda.')
  })
})

describe('cadastro', () => {
  it('adiciona um código digitado, sem espaços em volta', async () => {
    const barcodes: Barcode[] = []
    const create = vi.fn(() => {
      barcodes.push(barcode())
      return json(barcode(), 201)
    })
    openPage(barcodes, { 'POST /barcodes/sku/s1': create })
    await clickButton('Novo Código')
    await fill('Código de Barras', ' 789 ')
    await clickButton('Adicionar')
    await screen.findByText('789')
    expect(create).toHaveBeenCalledExactlyOnceWith({ barcode: '789' })
  })

  it.each(['', '   '])('recusa o código "%s"', async (text) => {
    const create = vi.fn(() => json(barcode(), 201))
    openPage([], { 'POST /barcodes/sku/s1': create })
    await clickButton('Novo Código')
    await fill('Código de Barras', text)
    await clickButton('Adicionar')
    await screen.findByText('Obrigatório')
    expect(create).not.toHaveBeenCalled()
  })

  it('código de outro SKU mostra o motivo e mantém o que foi digitado', async () => {
    const message = 'O código de barras "789" já está cadastrado em outro SKU.'
    openPage([], { 'POST /barcodes/sku/s1': () => json({ message }, 409) })
    await clickButton('Novo Código')
    await fill('Código de Barras', '789')
    await clickButton('Adicionar')
    await waitFor(() => expect(toastError).toHaveBeenCalledExactlyOnceWith(message))
    expect(field().value).toBe('789')
  })

  it('a câmera preenche o campo e desliga', async () => {
    openPage([])
    await clickButton('Novo Código')
    await clickButton('Usar Câmera')
    await screen.findByRole('button', { name: 'Fechar Câmera' })
    act(() => camera.read('789'))
    expect(field().value).toBe('789')
    await waitFor(() => expect(camera.active.size).toBe(0))
  })

  it('fechar a janela desliga a câmera', async () => {
    openPage([])
    await clickButton('Novo Código')
    await clickButton('Usar Câmera')
    await screen.findByRole('button', { name: 'Fechar Câmera' })
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(camera.active.size).toBe(0))
  })
})

it('remove um código depois da confirmação', async () => {
  const barcodes = [barcode()]
  openPage(barcodes, {
    'DELETE /barcodes/b1': () => {
      barcodes.pop()
      return new Response(null, { status: 204 })
    },
  })
  await clickButton('Remover 789')
  await clickButton('Remover')
  await screen.findByText('Nenhum código cadastrado ainda.')
})

it('a contagem na tela de SKUs acompanha os códigos adicionados', async () => {
  const barcodes: Barcode[] = []
  openPage(
    barcodes,
    {
      'POST /barcodes/sku/s1': () => {
        barcodes.push(barcode())
        return json(barcode(), 201)
      },
    },
    '/admin/products/p1/skus',
  )
  await screen.findByRole('cell', { name: '0' })
  await userEvent.click(screen.getByRole('link', { name: '#7' }))
  await clickButton('Novo Código')
  await fill('Código de Barras', '789')
  await clickButton('Adicionar')
  await screen.findByText('789')
  await userEvent.click(screen.getByRole('link'))
  await screen.findByRole('cell', { name: '1' })
})

it('colaborador vê os códigos, sem adicionar ou remover', async () => {
  openPage([barcode()], {}, undefined, employee)
  await screen.findByText('789')
  screen.getByRole('button', { name: /Ordenar/ })
  expect(screen.queryByRole('button', { name: /Novo|Remover/ })).toBeNull()
  expect(screen.queryByText('Ações')).toBeNull()
})
