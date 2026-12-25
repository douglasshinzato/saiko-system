import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api'
import type { Product } from '@/types/api'
import { ProductForm, type ProductFormData } from '@/components/products/ProductForm'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'

// Aberta enquanto estiver montada
export function EditProductDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const queryClient = useQueryClient()

  const updateMutation = useMutation({
    mutationFn: (data: ProductFormData) => api.put<Product>(`/products/${product.id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] })
      queryClient.invalidateQueries({ queryKey: ['product', product.id] })
      queryClient.invalidateQueries({ queryKey: ['sku'] }) // a página de códigos exibe os dados do produto
      toast.success('Produto atualizado!')
      onClose()
    },
    onError: (e: ApiError) => toast.error(e.message),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar Produto</DialogTitle>
        </DialogHeader>
        <ProductForm
          defaultValues={{
            brand: product.brand,
            name: product.name,
            category: product.category,
          }}
          onSubmit={updateMutation.mutate}
          isLoading={updateMutation.isPending}
        />
      </DialogContent>
    </Dialog>
  )
}
