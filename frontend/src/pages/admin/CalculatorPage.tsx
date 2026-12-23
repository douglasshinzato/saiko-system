import { useState } from 'react'
import { Copy } from 'lucide-react'
import { toast } from 'sonner'
import { labelPrices } from '@/lib/labelPrices'
import { priceSchema } from '@/lib/price'
import { formatPrice } from '@/types/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const ROWS = [
  { key: 'installments', label: 'Crédito em 6x' },
  { key: 'credit', label: 'Crédito à vista' },
  { key: 'debit', label: 'Débito' },
] as const

// Copia só o número, como vai na etiqueta: "1250,00"
async function copyPrice(label: string, price: number) {
  const text = price.toFixed(2).replace('.', ',')
  try {
    await navigator.clipboard.writeText(text)
    toast.success(`${label} copiado: ${text}`)
  } catch {
    toast.error('Não foi possível copiar o preço.')
  }
}

export default function CalculatorPage() {
  const [input, setInput] = useState('')
  // O erro só aparece ao sair do campo, para não piscar enquanto a pessoa digita "29,"
  const [showError, setShowError] = useState(false)

  const parsed = priceSchema.safeParse(input)
  const prices = parsed.success ? labelPrices(Number(parsed.data.replace(',', '.'))) : null
  const error = showError && input.trim() ? parsed.error?.issues[0].message : undefined

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight">Calculadora de Etiquetas</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Digite o preço no débito para ver os três preços da etiqueta
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="debit-price">Preço no débito (R$)</Label>
        <Input
          id="debit-price"
          inputMode="decimal"
          autoComplete="off"
          maxLength={11}
          placeholder="ex: 89,90"
          value={input}
          onChange={(e) => {
            setInput(e.target.value)
            setShowError(false)
          }}
          onBlur={() => setShowError(true)}
        />
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>

      <Card>
        <CardContent className="divide-y pt-6">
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
                onClick={() => prices && copyPrice(label, prices[key])}
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
