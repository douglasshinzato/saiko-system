import { ArrowRight, Check, Pencil, Printer, RotateCcw, X } from 'lucide-react'
import { formatDateTime, formatPrice, type LabelOrder } from '@/types/api'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { LabelOrderStatusBadge } from './LabelOrderStatusBadge'

interface LabelOrderCardProps {
  order: LabelOrder
  isOwner: boolean
  isAdmin: boolean
  onComplete: () => void
  onEdit: () => void
  onRedo: () => void
  onCancel: () => void
}

export function LabelOrderCard({
  order,
  isOwner,
  isAdmin,
  onComplete,
  onEdit,
  onRedo,
  onCancel,
}: LabelOrderCardProps) {
  const isPending = order.status === 'PENDING'

  return (
    <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="break-words font-semibold">{order.productName}</h2>
          <LabelOrderStatusBadge status={order.status} />
        </div>
        {order.details && (
          <p className="break-words text-sm text-muted-foreground">{order.details}</p>
        )}
        <p className="flex flex-wrap items-center gap-2">
          {order.newPrice && (
            <>
              <span className="text-muted-foreground">{formatPrice(order.price)}</span>
              <ArrowRight className="h-4 w-4 text-muted-foreground" aria-label="reajustado para" />
            </>
          )}
          <span className="font-semibold">{formatPrice(order.newPrice ?? order.price)}</span>
        </p>
        <p className="text-xs text-muted-foreground">
          {order.quantity} {order.quantity === 1 ? 'etiqueta' : 'etiquetas'} · {order.requestedBy} ·{' '}
          {formatDateTime(order.createdAt)}
        </p>
        {order.printedAt && (
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <Printer className="h-3 w-3" /> Impresso em {formatDateTime(order.printedAt)}
          </p>
        )}
        {order.notes && <p className="break-words text-sm">Observações: {order.notes}</p>}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {isPending && isAdmin && (
          <Button size="sm" className="gap-2" onClick={onComplete}>
            <Check className="h-4 w-4" /> Concluir
          </Button>
        )}
        {isPending && isOwner && (
          <Button size="sm" variant="outline" className="gap-2" onClick={onEdit}>
            <Pencil className="h-4 w-4" /> Editar
          </Button>
        )}
        {isPending && (
          <Button size="sm" variant="outline" className="gap-2 text-destructive" onClick={onCancel}>
            <X className="h-4 w-4" /> Cancelar
          </Button>
        )}
        {!isPending && (
          <Button size="sm" variant="outline" className="gap-2" onClick={onRedo}>
            <RotateCcw className="h-4 w-4" /> Refazer
          </Button>
        )}
      </div>
    </Card>
  )
}
