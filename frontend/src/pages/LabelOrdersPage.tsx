import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api'
import { useAuth } from '@/hooks/useAuth'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { usePagedList } from '@/hooks/usePagedList'
import type { LabelOrder, LabelOrderInput, LabelOrderList } from '@/types/api'
import { CompleteOrderDialog } from '@/components/labels/CompleteOrderDialog'
import { LabelOrderCard } from '@/components/labels/LabelOrderCard'
import { LabelOrderTable } from '@/components/labels/LabelOrderTable'
import { LabelOrderForm } from '@/components/labels/LabelOrderForm'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Pagination } from '@/components/Pagination'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'

const STATUS_FILTERS = {
  PENDING: 'Pendentes',
  COMPLETED: 'Concluídos',
  CANCELLED: 'Cancelados',
  ALL: 'Todos',
} as const

type StatusFilter = keyof typeof STATUS_FILTERS

const FORM_TEXTS = {
  create: { title: 'Novo pedido', submit: 'Enviar pedido', success: 'Pedido enviado!' },
  edit: { title: 'Editar pedido', submit: 'Salvar', success: 'Pedido atualizado!' },
  redo: { title: 'Refazer pedido', submit: 'Enviar pedido', success: 'Pedido enviado!' },
} as const

type OpenForm = { mode: 'create' } | { mode: 'edit' | 'redo'; order: LabelOrder }

export default function LabelOrdersPage() {
  const queryClient = useQueryClient()
  const { user, isAdmin } = useAuth()
  const isWide = useMediaQuery('(min-width: 64rem)') // o lg do Tailwind
  const [form, setForm] = useState<OpenForm | null>(null)
  const [cancelling, setCancelling] = useState<LabelOrder | null>(null)
  const [completing, setCompleting] = useState<LabelOrder | null>(null)

  // O administrador começa pelo que falta imprimir; o colaborador, por todos os seus pedidos
  const [params] = useSearchParams()
  const statusParam = params.get('status') ?? ''
  const status: StatusFilter = Object.hasOwn(STATUS_FILTERS, statusParam)
    ? (statusParam as StatusFilter)
    : isAdmin
      ? 'PENDING'
      : 'ALL'

  const list = usePagedList<LabelOrderList>('label-orders', {
    filters: status === 'ALL' ? {} : { status },
    staleTime: 0, // outra pessoa pode ter criado ou concluído pedidos
  })
  const { data, isLoading, error, page, search } = list

  // Também atualiza a lista depois de um erro: outra pessoa pode ter encerrado o pedido
  const mutationOptions = {
    onError: (e: ApiError) => toast.error(e.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['label-orders'] }),
  }

  const saveMutation = useMutation({
    ...mutationOptions,
    mutationFn: ({ target, data }: { target: OpenForm; data: LabelOrderInput }) =>
      target.mode === 'edit'
        ? api.put<LabelOrder>(`/label-orders/${target.order.id}`, data)
        : api.post<LabelOrder>('/label-orders', data),
    onSuccess: (_order, { target }) => {
      toast.success(FORM_TEXTS[target.mode].success)
      setForm(null)
      if (target.mode !== 'edit') list.reset() // o pedido novo é o primeiro da lista
    },
  })

  const completeMutation = useMutation({
    ...mutationOptions,
    mutationFn: ({ id, notes }: { id: string; notes: string }) =>
      api.post<LabelOrder>(`/label-orders/${id}/complete`, { notes }),
    onSuccess: () => {
      // O reajuste muda o preço no catálogo
      for (const key of ['skus', 'sku', 'product']) {
        queryClient.invalidateQueries({ queryKey: [key] })
      }
      toast.success('Pedido concluído!')
      setCompleting(null)
    },
  })

  const cancelMutation = useMutation({
    ...mutationOptions,
    mutationFn: (id: string) => api.post<LabelOrder>(`/label-orders/${id}/cancel`, {}),
    onSuccess: () => toast.success('Pedido cancelado.'),
  })

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Etiquetas</h1>
          <p className="text-sm text-muted-foreground">
            {isAdmin ? 'Pedidos de etiquetas da loja' : 'Seus pedidos de etiquetas'}
          </p>
        </div>
        <Button
          id="btn-new-label-order"
          className="shrink-0 gap-2"
          onClick={() => setForm({ mode: 'create' })}
        >
          <Plus className="h-4 w-4" /> Novo pedido
        </Button>
      </div>

      <div className="flex gap-2">
        <Input
          placeholder={isAdmin ? 'Produto ou solicitante' : 'Produto'}
          value={list.searchInput}
          onChange={(e) => list.setSearchInput(e.target.value)}
          aria-label="Buscar pedido"
          className="flex-1"
        />
        <Select value={status} onValueChange={(value) => list.setFilter('status', value)}>
          <SelectTrigger id="order-status-filter" aria-label="Status" className="w-36 shrink-0">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(STATUS_FILTERS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-3">
        {isLoading && Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-28" />)}
        {error && <p className="py-10 text-center text-destructive">{error.message}</p>}
        {data?.orders.length === 0 && (
          <p className="py-10 text-center text-muted-foreground">
            {search || status !== 'ALL' ? 'Nenhum pedido encontrado.' : 'Nenhum pedido ainda.'}
          </p>
        )}
        {isWide && !!data?.orders.length && (
          <LabelOrderTable
            orders={data.orders}
            userId={user?.id}
            isAdmin={isAdmin}
            onComplete={setCompleting}
            onEdit={(order) => setForm({ mode: 'edit', order })}
            onRedo={(order) => setForm({ mode: 'redo', order })}
            onCancel={setCancelling}
          />
        )}
        {!isWide &&
          data?.orders.map((order) => (
            <LabelOrderCard
              key={order.id}
              order={order}
              isOwner={order.userId === user?.id}
              isAdmin={isAdmin}
              onComplete={() => setCompleting(order)}
              onEdit={() => setForm({ mode: 'edit', order })}
              onRedo={() => setForm({ mode: 'redo', order })}
              onCancel={() => setCancelling(order)}
            />
          ))}
      </div>

      {data && (
        <Pagination
          page={page}
          totalPages={data.totalPages}
          summary={`${data.total} pedidos`}
          onChange={list.changePage}
        />
      )}

      {form && (
        <Dialog open onOpenChange={(open) => !open && setForm(null)}>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{FORM_TEXTS[form.mode].title}</DialogTitle>
            </DialogHeader>
            <LabelOrderForm
              isRedo={form.mode === 'redo'}
              order={form.mode === 'create' ? undefined : form.order}
              submitLabel={FORM_TEXTS[form.mode].submit}
              onSubmit={(data) => saveMutation.mutate({ target: form, data })}
              isLoading={saveMutation.isPending}
            />
          </DialogContent>
        </Dialog>
      )}

      {cancelling && (
        <ConfirmDialog
          title="Cancelar pedido?"
          confirmLabel="Cancelar pedido"
          cancelLabel="Voltar"
          onConfirm={() => cancelMutation.mutate(cancelling.id)}
          onClose={() => setCancelling(null)}
        >
          O pedido de <strong>{cancelling.productName}</strong> não será impresso. Ele fica na lista
          de cancelados por 30 dias.
        </ConfirmDialog>
      )}

      {completing && (
        <CompleteOrderDialog
          order={completing}
          onClose={() => setCompleting(null)}
          onComplete={(notes) => completeMutation.mutate({ id: completing.id, notes })}
          isLoading={completeMutation.isPending}
        />
      )}
    </div>
  )
}
