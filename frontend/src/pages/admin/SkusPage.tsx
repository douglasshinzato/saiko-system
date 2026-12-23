import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Plus, Pencil, Trash2, Barcode, ArrowLeft, ArrowUpDown, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api'
import { useAuth } from '@/hooks/useAuth'
import type { Product, Sku } from '@/types/api'
import { formatPrice, formatSkuName } from '@/types/api'
import { SKU_SORT_LABELS, loadSkuSort, saveSkuSort, sortSkus, type SkuSort } from '@/lib/skuSort'
import { EditProductDialog } from '@/components/products/EditProductDialog'
import { PriceHistoryDialog } from '@/components/skus/PriceHistoryDialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'

const skuSchema = z.object({
  sku: z.string().trim().min(1, 'Obrigatório'),
  description: z.string().trim().min(1, 'Obrigatório'),
  price: z
    .string()
    .trim()
    .regex(/^\d+([.,]\d{1,2})?$/, 'Preço inválido (ex: 29,90)')
    .refine((price) => /[1-9]/.test(price), 'Preço inválido: deve ser maior que zero'),
})

type SkuFormData = z.infer<typeof skuSchema>

function SkuForm({
  defaultValues,
  onSubmit,
  isLoading,
}: {
  defaultValues?: SkuFormData
  onSubmit: (d: SkuFormData) => void
  isLoading: boolean
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SkuFormData>({ resolver: zodResolver(skuSchema), defaultValues })
  return (
    <form id="sku-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="sku-code">Código SKU</Label>
        <Input id="sku-code" placeholder="ex: CALCA-FLEX-P-GG" {...register('sku')} />
        {errors.sku && <p className="text-sm text-destructive">{errors.sku.message}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="sku-description">Descrição</Label>
        <Input id="sku-description" placeholder="ex: P ao GG" {...register('description')} />
        {errors.description && (
          <p className="text-sm text-destructive">{errors.description.message}</p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="sku-price">Preço (R$)</Label>
        <Input id="sku-price" placeholder="ex: 89,90" {...register('price')} />
        {errors.price && <p className="text-sm text-destructive">{errors.price.message}</p>}
      </div>
      <Button id="sku-form-submit" type="submit" className="w-full" disabled={isLoading}>
        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Salvar
      </Button>
    </form>
  )
}

// Normaliza "29,90" → "29.90" para o backend
function normalizePrice(raw: string) {
  return raw.replace(',', '.')
}

export default function SkusPage() {
  const { productId } = useParams<{ productId: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { isAdmin } = useAuth()
  const [createOpen, setCreateOpen] = useState(false)
  const [editSku, setEditSku] = useState<Sku | null>(null)
  const [sort, setSort] = useState<SkuSort>(loadSkuSort)

  const { data: product, isLoading: loadingProduct } = useQuery<Product>({
    queryKey: ['product', productId],
    queryFn: () => api.get<Product>(`/products/${productId}`),
  })

  const { data: skus, isLoading: loadingSkus } = useQuery<Sku[]>({
    queryKey: ['skus', productId],
    queryFn: () => api.get<Sku[]>(`/skus/product/${productId}`),
    enabled: !!productId,
    staleTime: 0, // a equipe consulta preços aqui, então cada visita busca os atuais
  })

  // Os cards exibem o nome do produto, então só aparecem quando os dois carregam
  const isLoading = loadingProduct || loadingSkus
  const sortedSkus = isLoading || !skus ? [] : sortSkus(skus, sort)

  const handleSortChange = (value: string) => {
    setSort(value as SkuSort)
    saveSkuSort(value as SkuSort)
  }

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['skus', productId] })
    queryClient.invalidateQueries({ queryKey: ['products'] })
  }

  const createMutation = useMutation({
    mutationFn: (d: SkuFormData) =>
      api.post<Sku>(`/skus/product/${productId}`, {
        ...d,
        price: parseFloat(normalizePrice(d.price)),
      }),
    onSuccess: () => {
      invalidate()
      toast.success('SKU criado!')
      setCreateOpen(false)
    },
    onError: (e: ApiError) => toast.error(e.message),
  })

  const updateMutation = useMutation({
    mutationFn: (d: SkuFormData) =>
      api.put<Sku>(`/skus/${editSku!.id}`, { ...d, price: parseFloat(normalizePrice(d.price)) }),
    onSuccess: (sku) => {
      invalidate()
      queryClient.invalidateQueries({ queryKey: ['sku', sku.id] })
      toast.success('SKU atualizado!')
      setEditSku(null)
    },
    onError: (e: ApiError) => toast.error(e.message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/skus/${id}`),
    onSuccess: () => {
      toast.success('SKU excluído.')
      // A API exclui o produto junto com o último SKU, então esta tela deixa de existir
      if (skus?.length === 1) {
        queryClient.invalidateQueries({ queryKey: ['products'] })
        navigate('/admin/products', { replace: true })
      } else {
        invalidate()
      }
    },
    onError: (e: ApiError) => toast.error(e.message),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Link to="/admin/products" className="mt-1">
            <Button variant="ghost" size="icon" className="shrink-0">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            {loadingProduct ? (
              <div className="space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-8 w-64" />
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-2 flex-wrap mb-1.5">
                  {product?.category && (
                    <Badge
                      variant="secondary"
                      className="text-[9px] px-2 py-0.5 font-bold uppercase tracking-wider"
                    >
                      {product?.category}
                    </Badge>
                  )}
                  {product?.brand && (
                    <Badge variant="outline" className="text-[9px] px-2 py-0.5 border-border">
                      Marca: {product?.brand}
                    </Badge>
                  )}
                </div>
                <h1 className="text-2xl font-bold tracking-tight leading-tight">{product?.name}</h1>
                <p className="text-sm text-muted-foreground font-medium mt-0.5">
                  SKUs e grupos de preço
                </p>
                {isAdmin && product && (
                  <EditProductDialog product={product}>
                    <Button
                      id="btn-edit-product"
                      variant="outline"
                      size="sm"
                      className="mt-3 gap-2"
                    >
                      <Pencil className="h-4 w-4" /> Editar produto
                    </Button>
                  </EditProductDialog>
                )}
              </div>
            )}
          </div>
        </div>
        {isAdmin && (
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button id="btn-new-sku" className="w-full sm:w-auto gap-2">
                <Plus className="h-4 w-4" /> Novo SKU
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Novo SKU</DialogTitle>
              </DialogHeader>
              <SkuForm onSubmit={createMutation.mutate} isLoading={createMutation.isPending} />
            </DialogContent>
          </Dialog>
        )}
      </div>

      {sortedSkus.length > 0 && (
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button id="btn-sort-skus" variant="outline" size="sm" className="gap-2">
                <ArrowUpDown className="h-4 w-4" /> Ordenar: {SKU_SORT_LABELS[sort]}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuRadioGroup value={sort} onValueChange={handleSortChange}>
                {Object.entries(SKU_SORT_LABELS).map(([value, label]) => (
                  <DropdownMenuRadioItem key={value} value={value}>
                    {label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {isLoading &&
          Array.from({ length: 3 }).map((_, i) => (
            <Card key={i}>
              <CardHeader className="pb-2">
                <Skeleton className="h-5 w-1/2" />
                <Skeleton className="h-4 w-3/4" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-6 w-1/3 mb-4" />
                <div className="flex justify-end gap-1">
                  <Skeleton className="h-9 w-9" />
                  <Skeleton className="h-9 w-9" />
                  <Skeleton className="h-9 w-9" />
                </div>
              </CardContent>
            </Card>
          ))}
        {sortedSkus.map((sku) => (
          <Card key={sku.id} className="flex flex-col">
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle className="text-base">
                    {formatSkuName(product?.name ?? '', sku.description)}
                  </CardTitle>
                  <p className="font-mono text-sm text-muted-foreground mt-1">{sku.sku}</p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col justify-end mt-2">
              <div className="flex items-center justify-between mb-4">
                <span className="text-lg font-bold text-primary">{formatPrice(sku.price)}</span>
                <Badge variant="secondary" className="font-mono text-xs">
                  {sku.barcodes?.length || 0} {sku.barcodes?.length === 1 ? 'código' : 'códigos'}
                </Badge>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t">
                <Link to={`/admin/skus/${sku.id}/barcodes`}>
                  <Button
                    id={`btn-barcodes-${sku.id}`}
                    variant="outline"
                    size="sm"
                    className="gap-2 w-full sm:w-auto"
                    title="Códigos de barras"
                  >
                    <Barcode className="h-4 w-4" /> Códigos
                  </Button>
                </Link>
                {isAdmin && (
                  <>
                    <PriceHistoryDialog
                      sku={sku}
                      name={formatSkuName(product?.name ?? '', sku.description)}
                    />
                    <Dialog
                      open={editSku?.id === sku.id}
                      onOpenChange={(o) => !o && setEditSku(null)}
                    >
                      <DialogTrigger asChild>
                        <Button
                          id={`btn-edit-sku-${sku.id}`}
                          variant="ghost"
                          size="icon"
                          aria-label={`Editar ${sku.sku}`}
                          onClick={() => setEditSku(sku)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Editar SKU</DialogTitle>
                        </DialogHeader>
                        <SkuForm
                          defaultValues={{
                            sku: sku.sku,
                            description: sku.description,
                            price: sku.price.replace('.', ','),
                          }}
                          onSubmit={updateMutation.mutate}
                          isLoading={updateMutation.isPending}
                        />
                      </DialogContent>
                    </Dialog>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          id={`btn-delete-sku-${sku.id}`}
                          variant="ghost"
                          size="icon"
                          aria-label={`Excluir ${sku.sku}`}
                          className="text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Excluir SKU?</AlertDialogTitle>
                          <AlertDialogDescription>
                            O SKU{' '}
                            <strong>{formatSkuName(product?.name ?? '', sku.description)}</strong> (
                            {sku.sku}) e todos os seus códigos de barras serão excluídos.
                            {sortedSkus.length === 1 &&
                              ' Como é o único SKU, o produto pai também será excluído.'}
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction
                            className="bg-destructive hover:bg-destructive/90"
                            onClick={() => deleteMutation.mutate(sku.id)}
                          >
                            Excluir
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      {!isLoading && skus?.length === 0 && (
        <div className="py-12 text-center border rounded-lg border-dashed">
          <p className="text-muted-foreground">Nenhum SKU cadastrado ainda.</p>
        </div>
      )}
    </div>
  )
}
