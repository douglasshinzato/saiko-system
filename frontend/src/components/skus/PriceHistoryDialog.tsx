import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, History } from 'lucide-react'
import { api } from '@/lib/api'
import { formatPrice, type PriceChange, type Sku } from '@/types/api'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'

const formatDate = (date: string) =>
  new Date(date).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export function PriceHistoryDialog({ sku, name }: { sku: Sku; name: string }) {
  const [open, setOpen] = useState(false)
  const {
    data: changes,
    isLoading,
    error,
  } = useQuery<PriceChange[]>({
    queryKey: ['price-history', sku.id],
    queryFn: () => api.get<PriceChange[]>(`/skus/${sku.id}/price-history`),
    enabled: open,
    staleTime: 0, // outro admin pode ter mudado o preço
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          id={`btn-price-history-${sku.id}`}
          variant="ghost"
          size="icon"
          title="Histórico de preço"
          aria-label={`Histórico de preço de ${sku.sku}`}
        >
          <History className="h-4 w-4" />
        </Button>
      </DialogTrigger>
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
                  {formatDate(change.createdAt)} · {change.changedBy}
                </p>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}
