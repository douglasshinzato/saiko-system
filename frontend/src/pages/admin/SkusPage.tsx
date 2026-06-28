import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Plus, Pencil, Trash2, Barcode, ArrowLeft, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api'
import type { Product, Sku } from '@/types/api'
import { formatPrice } from '@/types/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'
import { Skeleton } from '@/components/ui/skeleton'

const skuSchema = z.object({
  sku: z.string().min(1, 'Obrigatório'),
  description: z.string().min(1, 'Obrigatório'),
  price: z.string().regex(/^\d+([.,]\d{1,2})?$/, 'Preço inválido (ex: 29,90)'),
})

type SkuFormData = z.infer<typeof skuSchema>

function SkuForm({ defaultValues, onSubmit, isLoading }: { defaultValues?: SkuFormData; onSubmit: (d: SkuFormData) => void; isLoading: boolean }) {
  const { register, handleSubmit, formState: { errors } } = useForm<SkuFormData>({ resolver: zodResolver(skuSchema), defaultValues })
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
        {errors.description && <p className="text-sm text-destructive">{errors.description.message}</p>}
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
  const queryClient = useQueryClient()
  const [createOpen, setCreateOpen] = useState(false)
  const [editSku, setEditSku] = useState<Sku | null>(null)

  const { data: product, isLoading: loadingProduct } = useQuery<Product>({
    queryKey: ['product', productId],
    queryFn: () => api.get<Product>(`/products/${productId}`),
  })

  const { data: skus, isLoading: loadingSkus } = useQuery<Sku[]>({
    queryKey: ['skus', productId],
    queryFn: () => api.get<Sku[]>(`/skus/product/${productId}`),
    enabled: !!productId,
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['skus', productId] })
    queryClient.invalidateQueries({ queryKey: ['products'] })
  }

  const createMutation = useMutation({
    mutationFn: (d: SkuFormData) => api.post<Sku>(`/skus/product/${productId}`, { ...d, price: parseFloat(normalizePrice(d.price)) }),
    onSuccess: () => { invalidate(); toast.success('SKU criado!'); setCreateOpen(false) },
    onError: (e: ApiError) => toast.error(e.message),
  })

  const updateMutation = useMutation({
    mutationFn: (d: SkuFormData) => api.put<Sku>(`/skus/${editSku!.id}`, { ...d, price: parseFloat(normalizePrice(d.price)) }),
    onSuccess: () => { invalidate(); toast.success('SKU atualizado!'); setEditSku(null) },
    onError: (e: ApiError) => toast.error(e.message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/skus/${id}`),
    onSuccess: () => { invalidate(); toast.success('SKU excluído.') },
    onError: (e: ApiError) => toast.error(e.message),
  })

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/admin/products">
          <Button variant="ghost" size="icon"><ArrowLeft className="h-4 w-4" /></Button>
        </Link>
        <div>
          {loadingProduct ? <Skeleton className="h-6 w-48" /> : (
            <h1 className="text-2xl font-bold tracking-tight">
              {product?.brand} — {product?.name}
            </h1>
          )}
          <p className="text-sm text-muted-foreground">SKUs e grupos de preço</p>
        </div>
        <div className="flex-1" />
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button id="btn-new-sku" className="gap-2"><Plus className="h-4 w-4" /> Novo SKU</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Novo SKU</DialogTitle></DialogHeader>
            <SkuForm onSubmit={createMutation.mutate} isLoading={createMutation.isPending} />
          </DialogContent>
        </Dialog>
      </div>

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Código</TableHead>
              <TableHead>Descrição</TableHead>
              <TableHead>Preço</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loadingSkus && Array.from({ length: 3 }).map((_, i) => (
              <TableRow key={i}>{Array.from({ length: 4 }).map((_, j) => <TableCell key={j}><Skeleton className="h-4 w-20" /></TableCell>)}</TableRow>
            ))}
            {skus?.map((sku) => (
              <TableRow key={sku.id}>
                <TableCell className="font-mono text-sm">{sku.sku}</TableCell>
                <TableCell>{sku.description}</TableCell>
                <TableCell className="font-semibold">{formatPrice(sku.price)}</TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Link to={`/admin/skus/${sku.id}/barcodes`}>
                      <Button id={`btn-barcodes-${sku.id}`} variant="ghost" size="icon" title="Códigos de barras">
                        <Barcode className="h-4 w-4" />
                      </Button>
                    </Link>
                    <Dialog open={editSku?.id === sku.id} onOpenChange={(o) => !o && setEditSku(null)}>
                      <DialogTrigger asChild>
                        <Button id={`btn-edit-sku-${sku.id}`} variant="ghost" size="icon" onClick={() => setEditSku(sku)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader><DialogTitle>Editar SKU</DialogTitle></DialogHeader>
                        <SkuForm
                          defaultValues={{ sku: sku.sku, description: sku.description, price: sku.price.replace('.', ',') }}
                          onSubmit={updateMutation.mutate}
                          isLoading={updateMutation.isPending}
                        />
                      </DialogContent>
                    </Dialog>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button id={`btn-delete-sku-${sku.id}`} variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Excluir SKU?</AlertDialogTitle>
                          <AlertDialogDescription>
                            O SKU <strong>{sku.sku}</strong> e todos os seus códigos de barras serão excluídos.
                            {skus.length === 1 && ' Como é o único SKU, o produto pai também será excluído.'}
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={() => deleteMutation.mutate(sku.id)}>
                            Excluir
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {!loadingSkus && skus?.length === 0 && (
              <TableRow><TableCell colSpan={4} className="py-10 text-center text-muted-foreground">Nenhum SKU cadastrado ainda.</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
