import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Tags } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api'
import type { LabelOrder, LabelOrderInput } from '@/types/api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { LabelOrderForm } from './LabelOrderForm'

// Pedido de etiqueta de um SKU, com o nome e o preço do catálogo. Aberto enquanto estiver montado
export function OrderLabelDialog({ skuId, onClose }: { skuId: string; onClose: () => void }) {
  const queryClient = useQueryClient()

  const mutation = useMutation({
    mutationFn: (data: LabelOrderInput) => api.post<LabelOrder>('/label-orders', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['label-orders'] })
      toast.success('Pedido enviado!')
      onClose()
    },
    onError: (e: ApiError) => toast.error(e.message),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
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

export function OrderLabelButton({ skuId }: { skuId: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        id={`btn-order-label-${skuId}`}
        variant="outline"
        className="w-full gap-2"
        onClick={() => setOpen(true)}
      >
        <Tags className="h-4 w-4" /> Pedir etiqueta
      </Button>
      {open && <OrderLabelDialog skuId={skuId} onClose={() => setOpen(false)} />}
    </>
  )
}
