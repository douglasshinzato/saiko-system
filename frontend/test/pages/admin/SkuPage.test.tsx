import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import SkuPage from '@/pages/admin/SkuPage'
import { json, mockApi } from '../../helpers/api'
import { employee, saveSession } from '../../helpers/auth'
import { product, sku } from '../../helpers/catalog'
import { renderPage } from '../../helpers/page'

function openPage(getSku: () => Response) {
  saveSession(employee)
  mockApi({ 'GET /auth/me': () => json(employee), 'GET /skus/s1': getSku })
  renderPage('/admin/skus/s1', {
    '/admin/skus/:skuId': <SkuPage />,
    '/admin/products/p1/skus': <p>Variações do produto</p>,
  })
}

it('mostra os valores como no scanner e volta para as variações', async () => {
  const discounts = { debitDiscount: '0', pixDiscount: '7.5', cashDiscount: '10' }
  openPage(() => json(sku({ ...discounts, product: product() })))

  await screen.findByText('Chinu Sure #7')
  const price = (label: string) => screen.getByText(label).nextElementSibling?.textContent
  expect(price('Preço base')).toMatch(/R\$\s29,90/)
  expect(price('Débito')).toMatch(/R\$\s29,90/)
  expect(price('Pix (−7,5%)')).toMatch(/R\$\s27,66/)
  expect(price('Dinheiro (−10%)')).toMatch(/R\$\s26,91/)
  screen.getByRole('button', { name: 'Pedir etiqueta' })

  await userEvent.click(screen.getByRole('link', { name: 'Voltar' }))
  await screen.findByText('Variações do produto')
})

it('avisa quando o SKU não existe', async () => {
  openPage(() => json({ message: 'SKU não encontrado.' }, 404))
  await screen.findByText('SKU não encontrado.')
})
