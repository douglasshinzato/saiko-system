import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { api } from '@/lib/api'
import { formatDateTime, formatPrice, type PriceChange, type Sku } from '@/types/api'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'

interface PriceHistoryDialogProps {
  sku: Sku
  name: string
  onClose: () => void
}

// Aberta enquanto estiver montada
export function PriceHistoryDialog({ sku, name, onClose }: PriceHistoryDialogProps) {
  const {
    data: changes,
    isLoading,
    error,
  } = useQuery<PriceChange[]>({
    queryKey: ['price-history', sku.id],
    queryFn: () => api.get<PriceChange[]>(`/skus/${sku.id}/price-history`),
    staleTime: 0, // outro admin pode ter mudado o preço
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Histórico de preço</DialogTitle>
          <DialogDescription>
            {name} · preço atual {formatPrice(sku.price)}
          </DialogDescription>
        </DialogHeader>
        {isLoading && <Skeleton className="h-12 w-full" />}
        {error && <p className="text-sm text-destructive">{error.message}</p>}
        {changes?.length === 0 && (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Nenhuma mudança de preço registrada.
          </p>
        )}
        {!!changes?.length && (
          <ul className="max-h-[60vh] divide-y overflow-y-auto">
            {changes.map((change) => (
              <li key={change.id} className="py-3">
                <p className="flex items-center gap-2">
                  <span className="text-muted-foreground">{formatPrice(change.oldPrice)}</span>
                  <ArrowRight className="h-4 w-4 text-muted-foreground" aria-label="para" />
                  <span className="font-semibold">{formatPrice(change.newPrice)}</span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatDateTime(change.createdAt)} · {change.changedBy}
                </p>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}
