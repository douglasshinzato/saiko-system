import { Copy } from 'lucide-react'
import { copyText } from '@/lib/clipboard'
import { labelPrices } from '@/lib/labelPrices'
import { priceToInput } from '@/lib/price'
import { formatPrice } from '@/types/api'
import { Button } from '@/components/ui/button'

const ROWS = [
  { key: 'installments', label: 'Crédito em 6x' },
  { key: 'credit', label: 'Crédito à vista' },
  { key: 'debit', label: 'Débito' },
] as const

// Os três preços da etiqueta, cada um com um botão que copia só o número, como "1250,00"
export function LabelPriceRows({
  price,
  debitDiscount,
}: {
  price: number | null
  debitDiscount: number
}) {
  const prices = price === null ? null : labelPrices(price, debitDiscount)
  return (
    <div className="divide-y">
      {ROWS.map(({ key, label }) => (
        <div key={key} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
          <span className="flex-1 text-sm text-muted-foreground">{label}</span>
          <span className="text-xl font-bold">{prices ? formatPrice(prices[key]) : '—'}</span>
          <Button
            variant="outline"
            size="icon"
            disabled={!prices}
            aria-label={`Copiar ${label}`}
            title={`Copiar ${label}`}
            onClick={() => prices && copyText(label, priceToInput(prices[key]))}
          >
            <Copy className="h-4 w-4" />
          </Button>
        </div>
      ))}
    </div>
  )
}
