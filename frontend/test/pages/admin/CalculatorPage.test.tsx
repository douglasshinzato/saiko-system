import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Toaster } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CalculatorPage from '@/pages/admin/CalculatorPage'
import { clickButton, fill, renderPage } from '../../helpers/page'

const FIELD = 'Preço base (R$)'
const copyButtons = () => screen.getAllByRole<HTMLButtonElement>('button', { name: /^Copiar/ })
// O Intl separa "R$" do valor com um espaço que não quebra a linha
const hasPrice = (price: string) =>
  screen.queryByText((text) => text.replace(/\s/g, ' ') === price) !== null

beforeEach(() => {
  renderPage('/', {
    '/': (
      <>
        <CalculatorPage />
        <Toaster />
      </>
    ),
  })
})

describe('CalculatorPage', () => {
  it('sem preço, não mostra valores nem deixa copiar', () => {
    expect(screen.getAllByText('—')).toHaveLength(3)
    expect(copyButtons().every((button) => button.disabled)).toBe(true)
  })

  it.each(['1000,00', '1000.00', ' 1000 '])('calcula os três preços de "%s"', async (text) => {
    await fill(FIELD, text)
    expect(hasPrice('R$ 1.250,00')).toBe(true)
    expect(hasPrice('R$ 1.062,50')).toBe(true)
    expect(hasPrice('R$ 1.000,00')).toBe(true)
  })

  it('o desconto só muda o preço no débito', async () => {
    await fill(FIELD, '1000')
    await fill('Desconto no débito (%)', '7,5')
    expect(hasPrice('R$ 1.250,00')).toBe(true)
    expect(hasPrice('R$ 1.062,50')).toBe(true)
    expect(hasPrice('R$ 925,00')).toBe(true)
  })

  it('com um desconto inválido, avisa e não mostra preços', async () => {
    await fill(FIELD, '1000')
    await fill('Desconto no débito (%)', '100')
    screen.getByText('Inválido (ex: 5 ou 7,5)')
    expect(screen.getAllByText('—')).toHaveLength(3)
  })

  it('copia só o número, com vírgula', async () => {
    const user = userEvent.setup() // simula a área de transferência
    await fill(FIELD, '1000')
    await user.click(screen.getByRole('button', { name: 'Copiar Crédito em 6x' }))
    expect(await navigator.clipboard.readText()).toBe('1250,00')
    await screen.findByText('Crédito em 6x copiado: 1250,00')
  })

  it('avisa quando não consegue copiar', async () => {
    userEvent.setup()
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('negado'))
    await fill(FIELD, '10')
    await clickButton('Copiar Débito')
    await screen.findByText('Não foi possível copiar.')
  })

  it.each([
    ['abc', 'Preço inválido (ex: 29,90)'],
    ['1.000,00', 'Preço inválido (ex: 29,90)'],
    ['0', 'Preço inválido: deve ser maior que zero'],
    ['1000000', 'Preço inválido: o máximo é 999999,99'],
  ])('recusa "%s", mas só avisa ao sair do campo', async (text, message) => {
    await fill(FIELD, text)
    expect(screen.queryByText(message)).toBeNull()
    await userEvent.tab()
    expect(screen.getByText(message)).toBeTruthy()
    expect(screen.getAllByText('—')).toHaveLength(3)
  })
})
