import { useState } from 'react'
import { AlertCircle, Copy, Loader2, Printer } from 'lucide-react'
import { copyText } from '@/lib/clipboard'
import { formatDateTime, formatPrice, type LabelOrder } from '@/types/api'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { LabelPriceRows } from './LabelPriceRows'
import { PrintLabels } from './PrintLabels'

const LABELS_PER_ROW = 3 // a impressora imprime fileiras de três etiquetas

interface CompleteOrderDialogProps {
  order: LabelOrder
  onClose: () => void
  onComplete: (notes: string) => void
  isLoading: boolean
}

// Reúne o que vai na etiqueta, para imprimir ou copiar, e conclui o pedido
export function CompleteOrderDialog({
  order,
  onClose,
  onComplete,
  isLoading,
}: CompleteOrderDialogProps) {
  const [notes, setNotes] = useState('')
  const [isPrinted, setIsPrinted] = useState(!!order.printedAt)
  // A API recusa a conclusão neste caso; o aviso evita imprimir a etiqueta antes de descobrir
  const catalogPrice = order.sku && Number(order.sku.price)
  const priceChanged =
    !!catalogPrice &&
    catalogPrice !== Number(order.price) &&
    catalogPrice !== Number(order.newPrice)
  const rows = Math.ceil(order.quantity / LABELS_PER_ROW)

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Concluir pedido</DialogTitle>
          <DialogDescription>
            {order.quantity} {order.quantity === 1 ? 'etiqueta' : 'etiquetas'} ({rows}{' '}
            {rows === 1 ? 'fileira' : 'fileiras'}) · {order.requestedBy}
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="break-words font-semibold">{order.productName}</p>
            {order.details && (
              <p className="break-words text-sm text-muted-foreground">{order.details}</p>
            )}
          </div>
          <Button
            variant="outline"
            size="icon"
            aria-label="Copiar nome em maiúsculas"
            title="Copiar nome em maiúsculas"
            onClick={() => copyText('Nome', order.productName.toUpperCase())}
          >
            <Copy className="h-4 w-4" />
          </Button>
        </div>
        {order.newPrice && (
          <p className="text-sm text-muted-foreground">
            Preço reajustado em 20%: de {formatPrice(order.price)} para{' '}
            <strong className="text-foreground">{formatPrice(order.newPrice)}</strong>.
            {order.skuId && ' Ao concluir, este passa a ser o preço do produto no catálogo.'}
          </p>
        )}
        {priceChanged && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              O preço no catálogo mudou para {formatPrice(catalogPrice)} depois deste pedido.
              Cancele e refaça o pedido.
            </AlertDescription>
          </Alert>
        )}
        <div className="rounded-lg border p-4">
          <LabelPriceRows
            price={Number(order.newPrice ?? order.price)}
            debitDiscount={Number(order.sku?.product.debitDiscount ?? 0)}
          />
        </div>
        {order.printedAt && (
          <Alert>
            <Printer className="h-4 w-4" />
            <AlertDescription>
              Estas etiquetas já foram impressas em {formatDateTime(order.printedAt)}.
            </AlertDescription>
          </Alert>
        )}
        <PrintLabels
          order={order}
          disabled={priceChanged}
          isPrinted={isPrinted}
          onPrinted={() => setIsPrinted(true)}
        />
        <form
          id="complete-order-form"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            onComplete(notes)
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="order-notes">Observações (opcional)</Label>
            <Input id="order-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          {isPrinted && (
            <p className="text-sm font-medium">
              As etiquetas saíram certas? Conclua o pedido
              {order.newPrice && order.skuId && ' para o preço novo valer no scanner'}.
            </p>
          )}
          <Button
            id="complete-order-submit"
            type="submit"
            variant={isPrinted ? 'default' : 'outline'}
            className="w-full"
            disabled={isLoading || priceChanged}
          >
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{' '}
            {isPrinted ? 'Sim, concluir pedido' : 'Marcar como concluído'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
