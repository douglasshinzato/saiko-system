import { useState } from 'react'
import { discountSchema } from '@/lib/discount'
import { parsePrice, priceSchema } from '@/lib/price'
import { LabelPriceRows } from '@/components/labels/LabelPriceRows'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export default function CalculatorPage() {
  const [input, setInput] = useState('')
  const [discountInput, setDiscountInput] = useState('')
  // O erro só aparece ao sair do campo, para não piscar enquanto a pessoa digita "29,"
  const [showError, setShowError] = useState(false)

  const parsed = priceSchema.safeParse(input)
  const discount = discountSchema.safeParse(discountInput)
  const price = parsed.success && discount.success ? parsePrice(parsed.data) : null
  const error = showError && input.trim() ? parsed.error?.issues[0].message : undefined

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight">Calculadora de Etiquetas</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Digite o preço base para ver os três preços da etiqueta
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="base-price">Preço base (R$)</Label>
        <Input
          id="base-price"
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

      <div className="space-y-2">
        <Label htmlFor="debit-discount">Desconto no débito (%)</Label>
        <Input
          id="debit-discount"
          inputMode="decimal"
          autoComplete="off"
          maxLength={5}
          placeholder="0"
          value={discountInput}
          onChange={(e) => setDiscountInput(e.target.value)}
        />
        {discount.error && (
          <p className="text-sm text-destructive">{discount.error.issues[0].message}</p>
        )}
      </div>

      <Card>
        <CardContent className="pt-6">
          <LabelPriceRows price={price} debitDiscount={discount.data ?? 0} />
        </CardContent>
      </Card>
    </div>
  )
}
