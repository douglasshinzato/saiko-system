import { ArrowRight, Check, Pencil, Printer, RotateCcw, X } from 'lucide-react'
import { formatDateTime, formatPrice, type LabelOrder, type LabelOrderStatus } from '@/types/api'
import { Badge, type BadgeProps } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'

const STATUS: Record<LabelOrderStatus, { label: string; variant: BadgeProps['variant'] }> = {
  PENDING: { label: 'Pendente', variant: 'default' },
  COMPLETED: { label: 'Concluído', variant: 'secondary' },
  CANCELLED: { label: 'Cancelado', variant: 'outline' },
}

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
  const { label, variant } = STATUS[order.status]
  const isPending = order.status === 'PENDING'

  return (
    <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="break-words font-semibold">{order.productName}</h2>
          <Badge variant={variant}>{label}</Badge>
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
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="sm" variant="outline" className="gap-2 text-destructive">
                <X className="h-4 w-4" /> Cancelar
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Cancelar pedido?</AlertDialogTitle>
                <AlertDialogDescription>
                  O pedido de <strong>{order.productName}</strong> não será impresso. Ele fica na
                  lista de cancelados por 30 dias.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Voltar</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive hover:bg-destructive/90"
                  onClick={onCancel}
                >
                  Cancelar pedido
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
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
