import { labelPrices } from './labelPrices.js'

// Comandos TSPL da etiqueta de preço, para a Gprinter GP-1625T (203 dpi: 8 pontos = 1 mm).
// O rolo tem fileiras de três etiquetas de 34 x 23 mm, sem espaço entre elas e com 3 mm entre
// as fileiras. As medidas ficam aqui, e não no programa da loja, para que um ajuste de posição
// não exija mexer no computador de lá.
const LABELS_PER_ROW = 3
const LABEL_WIDTH = 272
const LEFT_EDGE = 8 // sobra de 1 mm do papel à esquerda da primeira etiqueta
const PADDING = 12
const CONDITION_GAP = 6
const VALUE_X = 22 // depois de "R$"

const SETUP = [
  'SIZE 104 mm,23 mm',
  'GAP 3 mm,0 mm',
  'SPEED 2',
  'DENSITY 4',
  'DIRECTION 1',
  'REFERENCE 0,0',
]

// Fontes internas da impressora, de largura fixa, em pontos
const FONTS = {
  small: { id: '1', width: 8, height: 12 },
  medium: { id: '2', width: 12, height: 20 },
  large: { id: '3', width: 16, height: 24 },
}
type Font = (typeof FONTS)[keyof typeof FONTS]

const text = (x: number, y: number, font: Font, content: string) =>
  `TEXT ${x},${y},"${font.id}",0,1,1,"${content}"`

const formatValue = (value: number) =>
  value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// "R$", o valor e a condição, alinhados pela base. Um valor longo usa uma fonte menor, para a
// condição não sair da etiqueta.
function priceLine(x: number, y: number, value: string, condition: string) {
  const room =
    LABEL_WIDTH - 2 * PADDING - VALUE_X - CONDITION_GAP - condition.length * FONTS.small.width
  const font =
    [FONTS.large, FONTS.medium].find(({ width }) => value.length * width <= room) ?? FONTS.small
  const bottom = y + FONTS.large.height
  const smallY = bottom - FONTS.small.height
  return [
    text(x, smallY, FONTS.small, 'R$'),
    text(x + VALUE_X, bottom - font.height, font, value),
    text(x + VALUE_X + value.length * font.width + CONDITION_GAP, smallY, FONTS.small, condition),
  ]
}

function label(column: number, name: string, price: number, debitDiscount: number) {
  const left = LEFT_EDGE + column * LABEL_WIDTH
  const x = left + PADDING
  const prices = labelPrices(price, debitDiscount)
  const store = 'saiko pesca'
  return [
    text(x, 18, FONTS.medium, name),
    ...priceLine(x, 48, formatValue(prices.installments), '6x no cartao'),
    ...priceLine(x, 82, formatValue(prices.credit), 'cred a vista'),
    ...priceLine(x, 116, formatValue(prices.debit), 'debito n.'),
    text(left + (LABEL_WIDTH - store.length * FONTS.small.width) / 2, 150, FONTS.small, store),
  ]
}

// Imprime fileiras completas: a que tivesse só uma ou duas etiquetas gastaria o mesmo papel
export function labelTspl(name: string, price: number, debitDiscount: number, quantity: number) {
  const rows = Math.ceil(quantity / LABELS_PER_ROW)
  const labels = Array.from({ length: LABELS_PER_ROW }, (_, column) =>
    label(column, name, price, debitDiscount),
  )
  return [...SETUP, 'CLS', ...labels.flat(), `PRINT ${rows},1`, ''].join('\r\n')
}
