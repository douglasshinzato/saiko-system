import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { OrderLabelButton } from '@/components/labels/OrderLabelButton'
import { json, mockApi } from '../helpers/api'
import { product, sku } from '../helpers/catalog'
import { clickButton, fill, renderPage } from '../helpers/page'

it('pede a etiqueta de um SKU sem digitar nome nem preço', async () => {
  const create = vi.fn((_body: unknown) => json({}, 201))
  mockApi({
    'GET /skus/s1': () => json(sku({ product: product() })),
    'POST /label-orders': create,
  })
  renderPage('/', { '/': <OrderLabelButton skuId="s1" /> })

  await clickButton('Pedir etiqueta')
  await screen.findByText('Chinu Sure #7')
  await fill('Etiquetas', '3')
  await userEvent.click(screen.getByRole('combobox', { name: 'Precisa de reajuste?' }))
  await userEvent.click(await screen.findByRole('option', { name: 'Não, manter o preço atual' }))
  await clickButton('Enviar pedido')

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(create.mock.calls[0]![0]).toEqual({
    skuId: 's1',
    productName: 'Chinu Sure #7',
    details: '',
    price: 29.9,
    needsPriceUpdate: false,
    quantity: 3,
  })
})

it('mostra o erro quando o SKU não existe mais', async () => {
  mockApi({ 'GET /skus/s1': () => json({ message: 'SKU não encontrado.' }, 403) })
  renderPage('/', { '/': <OrderLabelButton skuId="s1" /> })
  await clickButton('Pedir etiqueta')
  await screen.findByText('SKU não encontrado.')
})
