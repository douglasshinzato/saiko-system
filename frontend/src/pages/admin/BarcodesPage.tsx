import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Plus, Trash2, ArrowLeft, Loader2, ScanBarcode, X, AlertCircle } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api'
import { useAuth } from '@/hooks/useAuth'
import type { Barcode, Sku } from '@/types/api'
import { formatSkuName } from '@/types/api'
import {
  BARCODE_SORT_LABELS,
  loadBarcodeSort,
  saveBarcodeSort,
  sortBarcodes,
  type BarcodeSort,
} from '@/lib/barcodeSort'
import { SortMenu } from '@/components/SortMenu'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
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
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useBarcodeScan, SCANNER_ELEMENT_ID } from '@/hooks/useBarcodeScan'

const barcodeSchema = z.object({
  barcode: z.string().trim().min(1, 'Obrigatório'),
})

type BarcodeFormData = z.infer<typeof barcodeSchema>

export default function BarcodesPage() {
  const { skuId } = useParams<{ skuId: string }>()
  const queryClient = useQueryClient()
  const { isAdmin } = useAuth()
  const [createOpen, setCreateOpen] = useState(false)
  const [sort, setSort] = useState<BarcodeSort>(loadBarcodeSort)

  const { data: sku, isLoading: loadingSku } = useQuery<Sku>({
    queryKey: ['sku', skuId],
    queryFn: () => api.get<Sku>(`/skus/${skuId}`),
  })

  const { data: barcodes, isLoading: loadingBarcodes } = useQuery<Barcode[]>({
    queryKey: ['barcodes', skuId],
    queryFn: () => api.get<Barcode[]>(`/barcodes/sku/${skuId}`),
    enabled: !!skuId,
  })

  const handleSortChange = (value: BarcodeSort) => {
    setSort(value)
    saveBarcodeSort(value)
  }

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['barcodes', skuId] })
    // Atualiza já a contagem de códigos da página de SKUs, que não está montada agora
    queryClient.invalidateQueries({ queryKey: ['skus'], refetchType: 'all' })
    queryClient.invalidateQueries({ queryKey: ['products'] }) // a busca de produtos também usa os códigos
  }

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<BarcodeFormData>({ resolver: zodResolver(barcodeSchema) })

  const handleScan = (code: string) => {
    setValue('barcode', code, { shouldValidate: true })
    stopScan()
  }

  const { isScanning, cameraError, startScan, stopScan } = useBarcodeScan({ onScan: handleScan })

  const createMutation = useMutation({
    mutationFn: (d: BarcodeFormData) => api.post<Barcode>(`/barcodes/sku/${skuId}`, d),
    onSuccess: () => {
      invalidate()
      toast.success('Código adicionado!')
      setCreateOpen(false)
      reset()
    },
    onError: (e: ApiError) => toast.error(e.message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/barcodes/${id}`),
    onSuccess: () => {
      invalidate()
      toast.success('Código removido.')
    },
    onError: (e: ApiError) => toast.error(e.message),
  })

  const backProductId = sku?.productId

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Link
            to={backProductId ? `/admin/products/${backProductId}/skus` : '/admin/products'}
            className="mt-1"
          >
            <Button variant="ghost" size="icon" className="shrink-0">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            {loadingSku ? (
              <div className="space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-8 w-64" />
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-2 flex-wrap mb-1.5">
                  {sku?.product?.category && (
                    <Badge
                      variant="secondary"
                      className="text-[9px] px-2 py-0.5 font-bold uppercase tracking-wider"
                    >
                      {sku.product.category}
                    </Badge>
                  )}
                  {sku?.product?.brand && (
                    <Badge variant="outline" className="text-[9px] px-2 py-0.5 border-border">
                      Marca: {sku.product.brand}
                    </Badge>
                  )}
                </div>
                <h1 className="text-2xl font-bold tracking-tight leading-tight">
                  {sku?.product
                    ? formatSkuName(sku.product.name, sku.description)
                    : 'Produto sem nome'}
                </h1>
                <p className="font-mono text-sm text-muted-foreground mt-1">{sku?.sku}</p>
              </div>
            )}
          </div>
        </div>
        {isAdmin && (
          <Dialog
            open={createOpen}
            onOpenChange={(o) => {
              setCreateOpen(o)
              if (!o) {
                reset()
                stopScan() // também cancela uma câmera que ainda está ligando
              }
            }}
          >
            <DialogTrigger asChild>
              <Button id="btn-new-barcode" className="w-full sm:w-auto gap-2">
                <Plus className="h-4 w-4" /> Novo Código
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Adicionar Código de Barras</DialogTitle>
              </DialogHeader>

              <div className="space-y-4 pt-2">
                <div id={SCANNER_ELEMENT_ID} className="w-full overflow-hidden rounded-lg" />

                {cameraError && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>{cameraError}</AlertDescription>
                  </Alert>
                )}

                <div className="flex justify-center">
                  {!isScanning ? (
                    <Button
                      id="btn-start-scan"
                      variant="outline"
                      className="w-full gap-2"
                      onClick={startScan}
                    >
                      <ScanBarcode className="h-4 w-4" /> Usar Câmera
                    </Button>
                  ) : (
                    <Button
                      id="btn-stop-scan"
                      variant="secondary"
                      className="w-full gap-2"
                      onClick={stopScan}
                    >
                      <X className="h-4 w-4" /> Fechar Câmera
                    </Button>
                  )}
                </div>
              </div>

              <form
                id="barcode-form"
                onSubmit={handleSubmit((d) => createMutation.mutate(d))}
                className="space-y-4"
              >
                <div className="space-y-2">
                  <Label htmlFor="barcode-input">Código de Barras</Label>
                  <Input
                    id="barcode-input"
                    placeholder="Escaneie ou digite o código"
                    autoFocus
                    {...register('barcode')}
                  />
                  {errors.barcode && (
                    <p className="text-sm text-destructive">{errors.barcode.message}</p>
                  )}
                </div>
                <Button
                  id="barcode-form-submit"
                  type="submit"
                  className="w-full"
                  disabled={createMutation.isPending}
                >
                  {createMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{' '}
                  Adicionar
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {!!barcodes?.length && (
        <SortMenu
          id="btn-sort-barcodes"
          labels={BARCODE_SORT_LABELS}
          value={sort}
          onChange={handleSortChange}
        />
      )}

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Código de Barras</TableHead>
              <TableHead className="hidden sm:table-cell">Adicionado em</TableHead>
              {isAdmin && <TableHead className="text-right">Ações</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loadingBarcodes &&
              Array.from({ length: 3 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell>
                    <Skeleton className="h-4 w-40" />
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Skeleton className="h-4 w-24" />
                  </TableCell>
                  {isAdmin && <TableCell />}
                </TableRow>
              ))}
            {sortBarcodes(barcodes ?? [], sort).map((b) => (
              <TableRow key={b.id}>
                <TableCell>
                  <Badge variant="outline" className="font-mono">
                    {b.barcode}
                  </Badge>
                </TableCell>
                <TableCell className="hidden sm:table-cell text-muted-foreground text-sm">
                  {new Date(b.createdAt).toLocaleDateString('pt-BR')}
                </TableCell>
                {isAdmin && (
                  <TableCell>
                    <div className="flex justify-end">
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            id={`btn-delete-barcode-${b.id}`}
                            variant="ghost"
                            size="icon"
                            aria-label={`Remover ${b.barcode}`}
                            className="text-destructive hover:text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Remover código?</AlertDialogTitle>
                            <AlertDialogDescription>
                              O código <strong className="font-mono">{b.barcode}</strong> será
                              removido permanentemente.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction
                              className="bg-destructive hover:bg-destructive/90"
                              onClick={() => deleteMutation.mutate(b.id)}
                            >
                              Remover
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
            {!loadingBarcodes && barcodes?.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={isAdmin ? 3 : 2}
                  className="py-10 text-center text-muted-foreground"
                >
                  Nenhum código cadastrado ainda.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
