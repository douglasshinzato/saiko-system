import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2 } from 'lucide-react'
import { api } from '@/lib/api'
import { DISCOUNTS, discountSchema, formatDiscount } from '@/lib/discount'
import { priceSchema } from '@/lib/price'
import type { Sku } from '@/types/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const SUGGESTION_DELAY_MS = 300

const editSkuSchema = z.object({
  sku: z.string().trim().min(1, 'Obrigatório'),
  description: z.string().trim().min(1, 'Obrigatório'),
  price: priceSchema,
  debitDiscount: discountSchema,
  pixDiscount: discountSchema,
  cashDiscount: discountSchema,
})

// No cadastro, o código em branco é gerado pela API
const createSkuSchema = editSkuSchema.extend({ sku: z.string().trim() })

export type SkuFormData = z.output<typeof editSkuSchema>

// Sem desconto, o campo fica vazio, com o 0 só como dica
const discountToInput = (discount?: string) =>
  Number(discount ?? 0) === 0 ? '' : formatDiscount(discount!)

// Código sugerido pela API, pedido só depois de uma pausa na digitação da descrição
function useSuggestedCode(productId: string | undefined, description: string) {
  const [settled, setSettled] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setSettled(description.trim()), SUGGESTION_DELAY_MS)
    return () => clearTimeout(timer)
  }, [description])

  const { data } = useQuery({
    queryKey: ['suggested-code', productId, settled],
    queryFn: () =>
      api.get<{ sku: string }>(
        `/skus/product/${productId}/suggested-code?${new URLSearchParams({ description: settled })}`,
      ),
    enabled: !!productId && !!settled,
    gcTime: 0, // o código sugerido deixa de estar livre assim que o SKU é criado
  })
  return data?.sku ?? ''
}

interface SkuFormProps {
  /** Informado só no cadastro: preenche o código automaticamente para este produto. */
  productId?: string
  sku?: Sku // ausente no cadastro
  onSubmit: (d: SkuFormData) => void
  isLoading: boolean
}

export function SkuForm({ productId, sku, onSubmit, isLoading }: SkuFormProps) {
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors },
  } = useForm<z.input<typeof editSkuSchema>, unknown, SkuFormData>({
    resolver: zodResolver(productId ? createSkuSchema : editSkuSchema),
    defaultValues: {
      sku: sku?.sku ?? '',
      description: sku?.description ?? '',
      price: sku?.price.replace('.', ',') ?? '',
      debitDiscount: discountToInput(sku?.debitDiscount),
      pixDiscount: discountToInput(sku?.pixDiscount),
      cashDiscount: discountToInput(sku?.cashDiscount),
    },
  })
  const [autoCode, setAutoCode] = useState(!!productId)
  const suggestedCode = useSuggestedCode(productId, useWatch({ control, name: 'description' }))

  useEffect(() => {
    if (autoCode) setValue('sku', suggestedCode)
  }, [autoCode, suggestedCode, setValue])

  // O código não alterado vai em branco: a API gera o definitivo, com a descrição final
  const submit = (d: SkuFormData) => onSubmit(autoCode ? { ...d, sku: '' } : d)

  return (
    <form id="sku-form" onSubmit={handleSubmit(submit)} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="sku-description">Descrição</Label>
        <Input id="sku-description" placeholder="ex: P ao GG" {...register('description')} />
        {errors.description && (
          <p className="text-sm text-destructive">{errors.description.message}</p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="sku-code">Código SKU</Label>
        <Input
          id="sku-code"
          placeholder="ex: MAR-CSF-11"
          {...register('sku', { onChange: () => setAutoCode(false) })}
        />
        {productId && (
          <p className="text-xs text-muted-foreground">
            Gerado a partir da descrição. Altere se quiser outro.
          </p>
        )}
        {errors.sku && <p className="text-sm text-destructive">{errors.sku.message}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="sku-price">Preço (R$)</Label>
        <Input id="sku-price" placeholder="ex: 89,90" {...register('price')} />
        {errors.price && <p className="text-sm text-destructive">{errors.price.message}</p>}
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Descontos (%)</legend>
        <div className="grid grid-cols-3 gap-3">
          {DISCOUNTS.map(({ key, label }) => (
            <div key={key} className="space-y-2">
              <Label htmlFor={`sku-${key}`} className="text-muted-foreground">
                {label}
              </Label>
              <Input
                id={`sku-${key}`}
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
      <Button id="sku-form-submit" type="submit" className="w-full" disabled={isLoading}>
        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Salvar
      </Button>
    </form>
  )
}
