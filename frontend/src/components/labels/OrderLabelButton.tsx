import { useState, type ComponentProps } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Tags } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api'
import type { LabelOrder, LabelOrderInput } from '@/types/api'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { LabelOrderForm } from './LabelOrderForm'

// Botão que abre o pedido de etiqueta de um SKU, com o nome e o preço do catálogo
export function OrderLabelButton({
  skuId,
  size,
}: {
  skuId: string
  size?: ComponentProps<typeof Button>['size']
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)

  const mutation = useMutation({
    mutationFn: (data: LabelOrderInput) => api.post<LabelOrder>('/label-orders', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['label-orders'] })
      toast.success('Pedido enviado!')
      setOpen(false)
    },
    onError: (e: ApiError) => toast.error(e.message),
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          id={`btn-order-label-${skuId}`}
          variant="outline"
          size={size}
          className="w-full gap-2"
        >
          <Tags className="h-4 w-4" /> Pedir etiqueta
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Pedir etiqueta</DialogTitle>
        </DialogHeader>
        <LabelOrderForm
          skuId={skuId}
          submitLabel="Enviar pedido"
          onSubmit={(data) => mutation.mutate(data)}
          isLoading={mutation.isPending}
        />
      </DialogContent>
    </Dialog>
  )
}
