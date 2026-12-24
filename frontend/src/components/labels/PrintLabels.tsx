import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2, Printer } from 'lucide-react'
import { toast } from 'sonner'
import { api, type ApiError } from '@/lib/api'
import { LABEL_NAME_MAX, toLabelName } from '@/lib/labelText'
import type { LabelOrder } from '@/types/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface PrintLabelsProps {
  order: LabelOrder
  disabled: boolean
  /** Já impresso: imprimir de novo deixa de ser a ação principal. */
  isPrinted: boolean
  onPrinted: () => void
}

// Imprime as etiquetas na loja. O nome pode ser encurtado sem mudar o do produto.
export function PrintLabels({ order, disabled, isPrinted, onPrinted }: PrintLabelsProps) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(order.productName)
  const labelName = toLabelName(name)
  const tooLong = labelName.length > LABEL_NAME_MAX

  const mutation = useMutation({
    mutationFn: () => api.post<void>(`/label-orders/${order.id}/print`, { labelName }),
    onSuccess: () => {
      toast.success('Etiquetas enviadas para a impressora!')
      onPrinted()
      queryClient.invalidateQueries({ queryKey: ['label-orders'] }) // mostra a data da impressão
    },
    onError: (e: ApiError) => toast.error(e.message),
  })

  return (
    <div className="space-y-2">
      <Label htmlFor="label-name">Nome na etiqueta</Label>
      <Input
        id="label-name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-invalid={tooLong}
        aria-describedby="label-name-help"
      />
      <p
        id="label-name-help"
        className={`break-words text-sm ${tooLong ? 'text-destructive' : 'text-muted-foreground'}`}
      >
        {tooLong
          ? `Encurte o nome: tem ${labelName.length} letras e cabem ${LABEL_NAME_MAX}.`
          : `Sai como “${labelName}”. O nome do produto não muda.`}
      </p>
      <Button
        id="print-labels"
        variant={isPrinted ? 'outline' : 'default'}
        className="w-full gap-2"
        disabled={disabled || !labelName || tooLong || mutation.isPending}
        onClick={() => mutation.mutate()}
      >
        {mutation.isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Printer className="h-4 w-4" />
        )}{' '}
        {isPrinted ? 'Imprimir de novo' : 'Imprimir etiquetas'}
      </Button>
    </div>
  )
}
