import type { LabelOrderStatus } from '@/types/api'
import { Badge } from '@/components/ui/badge'

const STATUS: Record<LabelOrderStatus, { label: string; className: string }> = {
  PENDING: { label: 'Pendente', className: 'bg-warning text-warning-foreground' },
  COMPLETED: { label: 'Concluído', className: 'bg-success text-success-foreground' },
  CANCELLED: { label: 'Cancelado', className: 'bg-danger text-danger-foreground' },
}

export function LabelOrderStatusBadge({ status }: { status: LabelOrderStatus }) {
  const { label, className } = STATUS[status]
  return (
    <Badge variant="outline" className={`border-transparent ${className}`}>
      {label}
    </Badge>
  )
}
