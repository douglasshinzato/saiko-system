import { useState } from 'react'
import { Copy, Loader2 } from 'lucide-react'
import { copyText } from '@/lib/clipboard'
import { formatPrice, type LabelOrder } from '@/types/api'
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

const LABELS_PER_ROW = 3 // a impressora imprime fileiras de três etiquetas

interface CompleteOrderDialogProps {
  order: LabelOrder
  onClose: () => void
  onComplete: (notes: string) => void
  isLoading: boolean
}

// Reúne o que vai na etiqueta, para copiar, e conclui o pedido
export function CompleteOrderDialog({
  order,
  onClose,
  onComplete,
  isLoading,
}: CompleteOrderDialogProps) {
  const [notes, setNotes] = useState('')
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
          </p>
        )}
        <div className="rounded-lg border p-4">
          <LabelPriceRows debit={Number(order.newPrice ?? order.price)} />
        </div>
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
          <Button id="complete-order-submit" type="submit" className="w-full" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Marcar como concluído
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
