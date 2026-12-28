import type { ReactNode } from 'react'
import { DISCOUNTS, applyDiscount, formatDiscount } from '@/lib/discount'
import { type LookupResult, formatPrice, formatSkuName } from '@/types/api'
import { OrderLabelButton } from '@/components/labels/OrderLabelButton'
import { Card, CardTitle } from '@/components/ui/card'

// Valores de um SKU, no resultado do scanner e na tela da variação.
// `children` são ações extras, abaixo de "Pedir etiqueta".
export function SkuPriceCard({
  sku,
  children,
}: {
  sku: LookupResult['sku']
  children?: ReactNode
}) {
  // Sem nenhum desconto, os três preços seriam iguais ao preço base
  const hasDiscount = DISCOUNTS.some(({ key }) => Number(sku.product[key]) > 0)

  return (
    <Card className="bg-card/50 p-5 space-y-4 shadow-md border-primary/30">
      <div>
        <CardTitle className="text-xl font-bold leading-tight">
          {formatSkuName(sku.product.name, sku.description)}
        </CardTitle>
        <p className="mt-1 text-sm text-muted-foreground">
          {sku.product.brand}, {sku.product.category}
        </p>
        {sku.sku && (
          <p className="text-xs text-muted-foreground font-medium mt-1">SKU: {sku.sku}</p>
        )}
      </div>

      <div className="border-t border-border/80 pt-3 flex items-center justify-between">
        <span className="text-sm font-medium text-muted-foreground">Preço base</span>
        <span className="text-3xl font-extrabold tracking-tight text-primary">
          {formatPrice(sku.price)}
        </span>
      </div>

      {hasDiscount && (
        <dl className="space-y-2">
          {DISCOUNTS.map(({ key, label }) => {
            const discount = Number(sku.product[key])
            return (
              <div key={key} className="flex items-baseline justify-between gap-3">
                <dt className="text-sm text-muted-foreground">
                  {label}
                  {discount > 0 && ` (−${formatDiscount(sku.product[key])}%)`}
                </dt>
                <dd className="text-lg font-semibold tabular-nums">
                  {formatPrice(applyDiscount(Number(sku.price), discount))}
                </dd>
              </div>
            )
          })}
        </dl>
      )}

      <OrderLabelButton skuId={sku.id} />
      {children}
    </Card>
  )
}
