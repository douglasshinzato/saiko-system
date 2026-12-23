import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Plus, Pencil, Trash2, Tag } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api'
import { useAuth } from '@/hooks/useAuth'
import type { Product, ProductList } from '@/types/api'
import { EditProductDialog } from '@/components/products/EditProductDialog'
import { ProductForm, type ProductFormData } from '@/components/products/ProductForm'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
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

const SEARCH_DELAY_MS = 300

export default function ProductsPage() {
  const queryClient = useQueryClient()
  const { isAdmin } = useAuth()
  const [createOpen, setCreateOpen] = useState(false)

  // Página e busca ficam na URL, para o "voltar" do navegador retornar ao mesmo ponto da lista
  const [params, setParams] = useSearchParams()
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1)
  const search = params.get('search') ?? ''
  const [searchInput, setSearchInput] = useState(search)

  const goTo = (nextPage: number, nextSearch = search) => {
    const next = new URLSearchParams()
    if (nextSearch) next.set('search', nextSearch)
    if (nextPage > 1) next.set('page', String(nextPage))
    setParams(next, { replace: true })
  }

  // Os botões ficam no fim da lista; a página nova começa a ser lida pelo topo
  const changePage = (nextPage: number) => {
    goTo(nextPage)
    window.scrollTo(0, 0)
  }

  // Espera uma pausa na digitação, para não consultar o servidor a cada letra
  useEffect(() => {
    const term = searchInput.trim()
    if (term === search) return
    const timer = setTimeout(() => goTo(1, term), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  })

  const { data, isLoading, isPlaceholderData } = useQuery<ProductList>({
    queryKey: ['products', { page, search }],
    queryFn: () =>
      api.get<ProductList>(`/products?${new URLSearchParams({ page: String(page), search })}`),
    placeholderData: keepPreviousData, // mantém a lista na tela enquanto a próxima carrega
  })
  const products = data?.products

  // Excluir o último item da última página deixa a página atual sem produtos
  const lastPage = Math.max(1, data?.totalPages ?? 1)
  useEffect(() => {
    if (data && !isPlaceholderData && page > lastPage) goTo(lastPage)
  })

  const createMutation = useMutation({
    mutationFn: (data: ProductFormData) => api.post<Product>('/products', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] })
      // O produto novo é o primeiro da lista
      setSearchInput('')
      goTo(1, '')
      toast.success('Produto criado!')
      setCreateOpen(false)
    },
    onError: (e: ApiError) => toast.error(e.message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/products/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] })
      toast.success('Produto excluído.')
    },
    onError: (e: ApiError) => toast.error(e.message),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Produtos</h1>
          <p className="text-sm text-muted-foreground">
            {isAdmin ? 'Gerencie' : 'Consulte'} o catálogo de produtos
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Input
            placeholder="Nome, marca ou código"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            aria-label="Buscar produto"
            className="w-full sm:w-72"
          />
          {isAdmin && (
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <DialogTrigger asChild>
                <Button id="btn-new-product" className="gap-2 shrink-0">
                  <Plus className="h-4 w-4" /> Novo Produto
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Novo Produto</DialogTitle>
                </DialogHeader>
                <ProductForm
                  onSubmit={createMutation.mutate}
                  isLoading={createMutation.isPending}
                />
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Marca</TableHead>
              <TableHead>Nome</TableHead>
              <TableHead className="hidden sm:table-cell">Categoria</TableHead>
              <TableHead className="text-right">{isAdmin ? 'Ações' : 'SKUs'}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading &&
              Array.from({ length: 4 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 4 }).map((_, j) => (
                    <TableCell key={j}>
                      <Skeleton className="h-4 w-24" />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            {products?.map((product) => (
              <TableRow key={product.id}>
                <TableCell className="font-medium">{product.brand}</TableCell>
                <TableCell>{product.name}</TableCell>
                <TableCell className="hidden sm:table-cell">
                  <Badge variant="outline">{product.category}</Badge>
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Link to={`/admin/products/${product.id}/skus`}>
                      <Button
                        id={`btn-skus-${product.id}`}
                        variant="ghost"
                        size="icon"
                        title="SKUs"
                        aria-label={`SKUs de ${product.name}`}
                      >
                        <Tag className="h-4 w-4" />
                      </Button>
                    </Link>
                    {isAdmin && (
                      <>
                        <EditProductDialog product={product}>
                          <Button
                            id={`btn-edit-${product.id}`}
                            variant="ghost"
                            size="icon"
                            aria-label={`Editar ${product.name}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        </EditProductDialog>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              id={`btn-delete-${product.id}`}
                              variant="ghost"
                              size="icon"
                              aria-label={`Excluir ${product.name}`}
                              className="text-destructive hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Excluir produto?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Isso excluirá{' '}
                                <strong>
                                  {product.brand} {product.name}
                                </strong>{' '}
                                e todos os seus SKUs e códigos de barras. Esta ação não pode ser
                                desfeita.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancelar</AlertDialogCancel>
                              <AlertDialogAction
                                className="bg-destructive hover:bg-destructive/90"
                                onClick={() => deleteMutation.mutate(product.id)}
                              >
                                Excluir
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {products?.length === 0 && !search && (
              <TableRow>
                <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                  Nenhum produto cadastrado ainda.
                </TableCell>
              </TableRow>
            )}
            {products?.length === 0 && search && (
              <TableRow>
                <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                  Nenhum produto encontrado.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">
            Página {page} de {data.totalPages} · {data.total} produtos
          </p>
          <div className="flex gap-2">
            <Button
              id="btn-previous-page"
              variant="outline"
              size="icon"
              aria-label="Página anterior"
              disabled={page <= 1}
              onClick={() => changePage(page - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              id="btn-next-page"
              variant="outline"
              size="icon"
              aria-label="Próxima página"
              disabled={page >= data.totalPages}
              onClick={() => changePage(page + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
