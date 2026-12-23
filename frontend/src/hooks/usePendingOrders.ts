import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { LabelOrderList } from '@/types/api'

const REFRESH_MS = 60_000

// Quantos pedidos de etiquetas esperam o administrador. Só consulta com o app à vista, para não
// manter o banco acordado; a chave faz a contagem acompanhar as mudanças feitas na tela Etiquetas.
export function usePendingOrders(enabled: boolean) {
  const { data } = useQuery({
    queryKey: ['label-orders', 'pending-count'],
    queryFn: () => api.get<LabelOrderList>('/label-orders?status=PENDING'),
    select: (list) => list.total,
    enabled,
    staleTime: REFRESH_MS,
    refetchInterval: REFRESH_MS,
  })
  return enabled ? (data ?? 0) : 0
}
