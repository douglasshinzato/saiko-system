import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { queryClient } from '@/lib/queryClient'
import ScannerPage from '@/pages/ScannerPage'
import { json, mockApi } from '../helpers/api'
import { camera, deny } from '../helpers/camera'

vi.mock('html5-qrcode', () => import('../helpers/camera'))
beforeEach(() => camera.reset())

const noDiscounts = { debitDiscount: '0', pixDiscount: '0', cashDiscount: '0' }
const found = (barcode: string, price = '29.9', discounts = noDiscounts) =>
  json({
    barcode,
    sku: {
      id: 's1',
      sku: 'CS-7',
      description: '#7',
      price,
      ...discounts,
      product: { id: 'p1', brand: 'Shimano', name: 'Chinu Sure', category: 'Anzol' },
    },
  })

function renderScanner(handlers: Parameters<typeof mockApi>[0]) {
  const fetchMock = mockApi(handlers)
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ScannerPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return fetchMock
}

const typeCode = (code: string) =>
  userEvent.type(screen.getByPlaceholderText(/digite o código/), `${code}{Enter}`)
const startCamera = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Escanear' }))
  await screen.findByRole('button', { name: 'Parar câmera' })
}

describe('busca digitada', () => {
  it('mostra o nome, o código do SKU, a marca, a categoria e o preço', async () => {
    renderScanner({ 'GET /lookup/789': () => found('789') })
    await typeCode(' 789 ')
    await screen.findByText('Chinu Sure #7')
    screen.getByText('SKU: CS-7')
    screen.getByText('Shimano, Anzol')
    screen.getByText(/R\$\s29,90/)
    expect(screen.queryByText('Débito')).toBeNull() // sem descontos, só o preço base
    expect(screen.getByRole('link', { name: 'Ver produto' }).getAttribute('href')).toBe(
      '/admin/products/p1/skus',
    )
  })

  it('mostra os três preços; sem desconto no débito, ele é o preço base', async () => {
    const discounts = { debitDiscount: '0', pixDiscount: '7.5', cashDiscount: '10' }
    renderScanner({ 'GET /lookup/789': () => found('789', '29.9', discounts) })
    await typeCode('789')
    const price = async (label: string) =>
      (await screen.findByText(label)).nextElementSibling?.textContent
    expect(await price('Débito')).toMatch(/R\$\s29,90/)
    expect(await price('Pix (−7,5%)')).toMatch(/R\$\s27,66/)
    expect(await price('Dinheiro (−10%)')).toMatch(/R\$\s26,91/)
  })

  it('avisa quando o código não existe', async () => {
    renderScanner({
      'GET /lookup/999': () => json({ message: 'Código de barras não encontrado.' }, 404),
    })
    await typeCode('999')
    await screen.findByText('Código de barras não encontrado.')
  })

  it('não consulta um código vazio', async () => {
    const fetchMock = renderScanner({})
    await typeCode('   ')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('consulta códigos com símbolos', async () => {
    renderScanner({ 'GET /lookup/AB%2F12%20%233%3F': () => found('AB/12 #3?') })
    await typeCode('AB/12 #3?')
    await screen.findByText('Chinu Sure #7')
  })

  it('consultar o mesmo código de novo busca o preço atual', async () => {
    const prices = ['29.9', '35']
    renderScanner({ 'GET /lookup/789': () => found('789', prices.shift()) })
    await typeCode('789')
    await screen.findByText(/29,90/)
    await typeCode('789')
    await screen.findByText(/35,00/)
  })

  it('"Novo scan" limpa o resultado', async () => {
    renderScanner({ 'GET /lookup/789': () => found('789') })
    await typeCode('789')
    await screen.findByText('Chinu Sure #7')
    await userEvent.click(screen.getByRole('button', { name: 'Novo scan' }))
    expect(screen.queryByText('Chinu Sure #7')).toBeNull()
  })
})

describe('busca pela câmera', () => {
  it('consulta o código lido uma vez e desliga a câmera', async () => {
    const fetchMock = renderScanner({ 'GET /lookup/789': () => found('789') })
    await startCamera()

    // A câmera lê o mesmo código várias vezes por segundo
    act(() => {
      camera.read('789')
      camera.read('789')
    })

    await screen.findByText('Chinu Sure #7')
    await waitFor(() => expect(camera.active.size).toBe(0))
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('ler o mesmo código de novo busca o preço atual e desliga a câmera', async () => {
    const prices = ['29.9', '35']
    renderScanner({ 'GET /lookup/789': () => found('789', prices.shift()) })
    await typeCode('789')
    await screen.findByText(/29,90/)

    await startCamera()
    act(() => camera.read('789'))

    await screen.findByText(/35,00/)
    await waitFor(() => expect(camera.active.size).toBe(0))
  })

  it('buscar digitando desliga a câmera', async () => {
    renderScanner({ 'GET /lookup/789': () => found('789') })
    await startCamera()
    await typeCode('789')
    await waitFor(() => expect(camera.active.size).toBe(0))
  })

  it('avisa quando a permissão da câmera é negada', async () => {
    camera.askPermission = deny
    renderScanner({})
    await userEvent.click(screen.getByRole('button', { name: 'Escanear' }))
    await screen.findByText(/Não foi possível acessar a câmera/)
  })
})
