import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2 } from 'lucide-react'
import { DISCOUNTS, discountSchema, formatDiscount } from '@/lib/discount'
import type { Product } from '@/types/api'
import { CategoryField } from '@/components/products/CategoryField'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const productSchema = z.object({
  brand: z.string().trim().min(1, 'Obrigatório'),
  name: z.string().trim().min(1, 'Obrigatório'),
  category: z.string().trim().min(1, 'Obrigatório'),
  debitDiscount: discountSchema,
  pixDiscount: discountSchema,
  cashDiscount: discountSchema,
})

export type ProductFormData = z.output<typeof productSchema>

// Sem desconto, o campo fica vazio, com o 0 só como dica
const discountToInput = (discount?: string) =>
  Number(discount ?? 0) === 0 ? '' : formatDiscount(discount!)

export function ProductForm({
  product,
  onSubmit,
  isLoading,
}: {
  product?: Product // ausente no cadastro
  onSubmit: (data: ProductFormData) => void
  isLoading: boolean
}) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<z.input<typeof productSchema>, unknown, ProductFormData>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      brand: product?.brand ?? '',
      name: product?.name ?? '',
      category: product?.category ?? '',
      debitDiscount: discountToInput(product?.debitDiscount),
      pixDiscount: discountToInput(product?.pixDiscount),
      cashDiscount: discountToInput(product?.cashDiscount),
    },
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
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Descontos (%)</legend>
        <div className="grid grid-cols-3 gap-3">
          {DISCOUNTS.map(({ key, label }) => (
            <div key={key} className="space-y-2">
              <Label htmlFor={`product-${key}`} className="text-muted-foreground">
                {label}
              </Label>
              <Input
                id={`product-${key}`}
                inputMode="decimal"
                placeholder="0"
                aria-invalid={!!errors[key]}
                {...register(key)}
              />
              {errors[key] && <p className="text-sm text-destructive">{errors[key]?.message}</p>}
            </div>
          ))}
        </div>
      </fieldset>
      <Button id="product-form-submit" type="submit" className="w-full" disabled={isLoading}>
        {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
        Salvar
      </Button>
    </form>
  )
}
