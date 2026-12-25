import type { LabelOrderStatus } from '@/types/api'
import { Badge, type BadgeProps } from '@/components/ui/badge'

const STATUS: Record<LabelOrderStatus, { label: string; variant: BadgeProps['variant'] }> = {
  PENDING: { label: 'Pendente', variant: 'secondary' },
  COMPLETED: { label: 'Concluído', variant: 'outline' },
  CANCELLED: { label: 'Cancelado', variant: 'outline' },
}

export function LabelOrderStatusBadge({ status }: { status: LabelOrderStatus }) {
  return <Badge variant={STATUS[status].variant}>{STATUS[status].label}</Badge>
}
