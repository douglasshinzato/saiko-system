import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const productSchema = z.object({
  brand: z.string().trim().min(1, 'Obrigatório'),
  name: z.string().trim().min(1, 'Obrigatório'),
  category: z.string().trim().min(1, 'Obrigatório'),
})

export type ProductFormData = z.infer<typeof productSchema>

export function ProductForm({
  defaultValues,
  onSubmit,
  isLoading,
}: {
  defaultValues?: ProductFormData
  onSubmit: (data: ProductFormData) => void
  isLoading: boolean
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ProductFormData>({
    resolver: zodResolver(productSchema),
    defaultValues,
  })

  return (
    <form id="product-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {(['brand', 'name', 'category'] as const).map((field) => (
        <div key={field} className="space-y-2">
          <Label htmlFor={`product-${field}`}>
            {{ brand: 'Marca', name: 'Nome', category: 'Categoria' }[field]}
          </Label>
          <Input id={`product-${field}`} {...register(field)} />
          {errors[field] && <p className="text-sm text-destructive">{errors[field]?.message}</p>}
        </div>
      ))}
      <Button id="product-form-submit" type="submit" className="w-full" disabled={isLoading}>
        {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
        Salvar
      </Button>
    </form>
  )
}
