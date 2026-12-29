import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { Plus, Pencil, Trash2, Barcode, ArrowLeft, History, Tags } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api'
import { DISCOUNTS, formatDiscount } from '@/lib/discount'
import { parsePrice } from '@/lib/price'
import { useAuth } from '@/hooks/useAuth'
import type { Product, Sku } from '@/types/api'
import { formatPrice, formatSkuName } from '@/types/api'
import { SKU_SORT_LABELS, loadSkuSort, saveSkuSort, sortSkus, type SkuSort } from '@/lib/skuSort'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { RowMenu } from '@/components/RowMenu'
import { SortMenu } from '@/components/SortMenu'
import { EditProductDialog } from '@/components/products/EditProductDialog'
import { OrderLabelDialog } from '@/components/labels/OrderLabelButton'
import { PriceHistoryDialog } from '@/components/skus/PriceHistoryDialog'
import { SkuForm, type SkuFormData } from '@/components/skus/SkuForm'
import { Button } from '@/components/ui/button'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

export default function SkusPage() {
  const { productId } = useParams<{ productId: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { isAdmin } = useAuth()
  const [createOpen, setCreateOpen] = useState(false)
  const [editProductOpen, setEditProductOpen] = useState(false)
  const [editSku, setEditSku] = useState<Sku | null>(null)
  const [deleting, setDeleting] = useState<Sku | null>(null)
  const [historySku, setHistorySku] = useState<Sku | null>(null)
  const [labelSku, setLabelSku] = useState<Sku | null>(null)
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

  // As janelas dos SKUs exibem o nome do produto, então a lista espera os dois
  const isLoading = loadingProduct || loadingSkus
  const sortedSkus = isLoading || !skus ? [] : sortSkus(skus, sort)

  const fullName = (sku: Sku) => formatSkuName(product?.name ?? '', sku.description)

  const handleSortChange = (value: SkuSort) => {
    setSort(value)
    saveSkuSort(value)
  }

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['skus', productId] })
    queryClient.invalidateQueries({ queryKey: ['products'] })
  }

  const createMutation = useMutation({
    mutationFn: (d: SkuFormData) =>
      api.post<Sku>(`/skus/product/${productId}`, {
        ...d,
        sku: d.sku || undefined, // sem código, a API gera um
        price: parsePrice(d.price),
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
      api.put<Sku>(`/skus/${editSku!.id}`, { ...d, price: parsePrice(d.price) }),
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
                <h1 className="text-2xl font-bold tracking-tight leading-tight">{product?.name}</h1>
                {product && (
                  <div className="mt-0.5 space-y-0.5 text-sm text-muted-foreground">
                    <p>
                      {product.brand}, {product.category}
                    </p>
                    <p>
                      Descontos:{' '}
                      {DISCOUNTS.map(
                        ({ key, label }) =>
                          `${label.toLowerCase()} ${formatDiscount(product[key])}%`,
                      ).join(', ')}
                    </p>
                  </div>
                )}
                {isAdmin && product && (
                  <Button
                    id="btn-edit-product"
                    variant="outline"
                    size="sm"
                    className="mt-3 gap-2"
                    onClick={() => setEditProductOpen(true)}
                  >
                    <Pencil className="h-4 w-4" /> Editar produto
                  </Button>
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
              <SkuForm
                productId={productId!}
                onSubmit={createMutation.mutate}
                isLoading={createMutation.isPending}
              />
            </DialogContent>
          </Dialog>
        )}
      </div>

      {sortedSkus.length > 0 && (
        <SortMenu
          id="btn-sort-skus"
          labels={SKU_SORT_LABELS}
          value={sort}
          onChange={handleSortChange}
        />
      )}

      {(isLoading || sortedSkus.length > 0) && (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Variação</TableHead>
                <TableHead className="hidden sm:table-cell">SKU</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Códigos de barras</TableHead>
                <TableHead className="text-right">Preço</TableHead>
                <TableHead>
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading &&
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell>
                      <Skeleton className="h-8 w-24" />
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <Skeleton className="h-4 w-24" />
                    </TableCell>
                    <TableCell className="hidden sm:table-cell" />
                    <TableCell>
                      <Skeleton className="ml-auto h-4 w-20" />
                    </TableCell>
                    <TableCell />
                  </TableRow>
                ))}
              {sortedSkus.map((sku) => (
                <TableRow key={sku.id}>
                  <TableCell>
                    <Link
                      to={`/admin/skus/${sku.id}/barcodes`}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {sku.description}
                    </Link>
                    <p className="text-xs text-muted-foreground sm:hidden">{sku.sku}</p>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">
                    {sku.sku}
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums text-muted-foreground sm:table-cell">
                    {sku.barcodes?.length ?? 0}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">
                    {formatPrice(sku.price)}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      {/* No celular, fica no menu */}
                      <Button
                        variant="outline"
                        size="sm"
                        className="hidden h-8 sm:inline-flex"
                        onClick={() => setLabelSku(sku)}
                      >
                        Pedir etiqueta
                      </Button>
                      <RowMenu label={`Ações de ${sku.sku}`}>
                        <DropdownMenuItem className="sm:hidden" onSelect={() => setLabelSku(sku)}>
                          <Tags /> Pedir etiqueta
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link to={`/admin/skus/${sku.id}/barcodes`}>
                            <Barcode /> Códigos de barras
                          </Link>
                        </DropdownMenuItem>
                        {isAdmin && (
                          <>
                            <DropdownMenuItem onSelect={() => setHistorySku(sku)}>
                              <History /> Histórico de preço
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => setEditSku(sku)}>
                              <Pencil /> Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onSelect={() => setDeleting(sku)}
                            >
                              <Trash2 /> Excluir
                            </DropdownMenuItem>
                          </>
                        )}
                      </RowMenu>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {!isLoading && skus?.length === 0 && (
        <div className="py-12 text-center border rounded-lg border-dashed">
          <p className="text-muted-foreground">Nenhum SKU cadastrado ainda.</p>
        </div>
      )}

      {editProductOpen && product && (
        <EditProductDialog product={product} onClose={() => setEditProductOpen(false)} />
      )}

      {labelSku && <OrderLabelDialog skuId={labelSku.id} onClose={() => setLabelSku(null)} />}

      {historySku && (
        <PriceHistoryDialog
          sku={historySku}
          name={fullName(historySku)}
          onClose={() => setHistorySku(null)}
        />
      )}

      {editSku && (
        <Dialog open onOpenChange={(open) => !open && setEditSku(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Editar SKU</DialogTitle>
            </DialogHeader>
            <SkuForm
              defaultValues={{
                sku: editSku.sku,
                description: editSku.description,
                price: editSku.price.replace('.', ','),
              }}
              onSubmit={updateMutation.mutate}
              isLoading={updateMutation.isPending}
            />
          </DialogContent>
        </Dialog>
      )}

      {deleting && (
        <ConfirmDialog
          title="Excluir SKU?"
          confirmLabel="Excluir"
          onConfirm={() => deleteMutation.mutate(deleting.id)}
          onClose={() => setDeleting(null)}
        >
          O SKU <strong>{fullName(deleting)}</strong> ({deleting.sku}) e todos os seus códigos de
          barras serão excluídos.
          {sortedSkus.length === 1 && ' Como é o único SKU, o produto pai também será excluído.'}
        </ConfirmDialog>
      )}
    </div>
  )
}
