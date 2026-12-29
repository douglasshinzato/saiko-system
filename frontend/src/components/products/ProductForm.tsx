import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2 } from 'lucide-react'
import { CategoryField } from '@/components/products/CategoryField'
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
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ProductFormData>({
    resolver: zodResolver(productSchema),
    defaultValues: defaultValues ?? { brand: '', name: '', category: '' },
  })

  return (
    <form id="product-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {(['brand', 'name'] as const).map((field) => (
        <div key={field} className="space-y-2">
          <Label htmlFor={`product-${field}`}>{{ brand: 'Marca', name: 'Nome' }[field]}</Label>
          <Input id={`product-${field}`} {...register(field)} />
          {errors[field] && <p className="text-sm text-destructive">{errors[field]?.message}</p>}
        </div>
      ))}
      <Controller
        name="category"
        control={control}
        render={({ field }) => (
          <CategoryField
            value={field.value}
            onChange={field.onChange}
            error={errors.category?.message}
          />
        )}
      />
      <Button id="product-form-submit" type="submit" className="w-full" disabled={isLoading}>
        {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
        Salvar
      </Button>
    </form>
  )
}
