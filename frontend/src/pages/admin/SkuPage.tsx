import { useQuery } from '@tanstack/react-query'
import { AlertCircle, ArrowLeft } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { api } from '@/lib/api'
import type { Product, Sku } from '@/types/api'
import { SkuPriceCard } from '@/components/skus/SkuPriceCard'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

export default function SkuPage() {
  const { skuId } = useParams<{ skuId: string }>()

  const {
    data: sku,
    isError,
    error,
  } = useQuery({
    queryKey: ['sku', skuId],
    queryFn: () => api.get<Sku & { product: Product }>(`/skus/${skuId}`),
    retry: false,
    staleTime: 0, // a equipe consulta preços aqui, então cada visita busca os atuais
  })

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon" className="shrink-0">
          <Link
            to={sku ? `/admin/products/${sku.productId}/skus` : '/admin/products'}
            aria-label="Voltar"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <h1 className="text-2xl font-bold tracking-tight">Valores</h1>
      </div>

      {isError ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      ) : sku ? (
        <SkuPriceCard sku={sku} />
      ) : (
        <Skeleton className="h-64 w-full rounded-lg" />
      )}
    </div>
  )
}
