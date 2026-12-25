import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Package, Plus, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api'
import { useAuth } from '@/hooks/useAuth'
import { usePagedList } from '@/hooks/usePagedList'
import type { Product, ProductList } from '@/types/api'
import { EditProductDialog } from '@/components/products/EditProductDialog'
import { ProductForm, type ProductFormData } from '@/components/products/ProductForm'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Pagination } from '@/components/Pagination'
import { RowMenu } from '@/components/RowMenu'
import { Button } from '@/components/ui/button'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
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

export default function ProductsPage() {
  const queryClient = useQueryClient()
  const { isAdmin } = useAuth()
  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [deleting, setDeleting] = useState<Product | null>(null)

  const list = usePagedList<ProductList>('products')
  const { data, isLoading, page, search } = list
  const products = data?.products

  const createMutation = useMutation({
    mutationFn: (data: ProductFormData) => api.post<Product>('/products', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] })
      list.reset() // o produto novo é o primeiro da lista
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
            value={list.searchInput}
            onChange={(e) => list.setSearchInput(e.target.value)}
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
              <TableHead>Produto</TableHead>
              <TableHead className="hidden sm:table-cell">Marca</TableHead>
              <TableHead className="hidden sm:table-cell">Categoria</TableHead>
              {isAdmin && (
                <TableHead>
                  <span className="sr-only">Ações</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading &&
              Array.from({ length: 4 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell>
                    <Skeleton className="h-8 w-40" />
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Skeleton className="h-4 w-24" />
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Skeleton className="h-4 w-24" />
                  </TableCell>
                  {isAdmin && <TableCell />}
                </TableRow>
              ))}
            {products?.map((product) => (
              <TableRow key={product.id}>
                <TableCell>
                  <Link
                    to={`/admin/products/${product.id}/skus`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {product.name}
                  </Link>
                  <p className="text-xs text-muted-foreground sm:hidden">{product.brand}</p>
                </TableCell>
                <TableCell className="hidden sm:table-cell">{product.brand}</TableCell>
                <TableCell className="hidden text-muted-foreground sm:table-cell">
                  {product.category}
                </TableCell>
                {isAdmin && (
                  <TableCell>
                    <div className="flex justify-end">
                      <RowMenu label={`Ações de ${product.name}`}>
                        <DropdownMenuItem asChild>
                          <Link to={`/admin/products/${product.id}/skus`}>
                            <Package /> Ver produto
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setEditing(product)}>
                          <Pencil /> Editar
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive"
                          onSelect={() => setDeleting(product)}
                        >
                          <Trash2 /> Excluir
                        </DropdownMenuItem>
                      </RowMenu>
                    </div>
                  </TableCell>
                )}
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

      {data && (
        <Pagination
          page={page}
          totalPages={data.totalPages}
          summary={`${data.total} produtos`}
          onChange={list.changePage}
        />
      )}

      {editing && <EditProductDialog product={editing} onClose={() => setEditing(null)} />}

      {deleting && (
        <ConfirmDialog
          title="Excluir produto?"
          confirmLabel="Excluir"
          onConfirm={() => deleteMutation.mutate(deleting.id)}
          onClose={() => setDeleting(null)}
        >
          Isso excluirá{' '}
          <strong>
            {deleting.brand} {deleting.name}
          </strong>{' '}
          e todos os seus SKUs e códigos de barras. Esta ação não pode ser desfeita.
        </ConfirmDialog>
      )}
    </div>
  )
}
