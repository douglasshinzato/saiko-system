import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2 } from 'lucide-react'
import { parsePrice, priceSchema, priceToInput } from '@/lib/price'
import type { LabelOrder, LabelOrderInput } from '@/types/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

const MAX_QUANTITY = 1000

const formSchema = z.object({
  productName: z.string().trim().min(1, 'Obrigatório'),
  details: z.string().trim(),
  price: priceSchema,
  // Sem valor inicial, para a pessoa não esquecer de responder
  needsPriceUpdate: z.string().min(1, 'Escolha uma opção'),
  quantity: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Quantidade inválida')
    .refine((q) => Number(q) >= 1 && Number(q) <= MAX_QUANTITY, 'Quantidade de 1 a 1.000'),
})

type FormData = z.infer<typeof formSchema>

interface LabelOrderFormProps {
  /** Pedido que preenche o formulário, ao editar ou refazer. */
  order?: LabelOrder
  submitLabel: string
  onSubmit: (data: LabelOrderInput) => void
  isLoading: boolean
}

export function LabelOrderForm({ order, submitLabel, onSubmit, isLoading }: LabelOrderFormProps) {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      productName: order?.productName ?? '',
      details: order?.details ?? '',
      price: order ? priceToInput(order.price) : '',
      needsPriceUpdate: order ? (order.newPrice ? 'yes' : 'no') : '',
      quantity: String(order?.quantity ?? 1),
    },
  })

  const submit = (d: FormData) =>
    onSubmit({
      productName: d.productName,
      details: d.details,
      price: parsePrice(d.price),
      needsPriceUpdate: d.needsPriceUpdate === 'yes',
      quantity: Number(d.quantity),
    })

  return (
    <form id="label-order-form" onSubmit={handleSubmit(submit)} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="order-product">Nome do produto</Label>
        <Input id="order-product" placeholder="ex: Chinu Sure #7" {...register('productName')} />
        {errors.productName && (
          <p className="text-sm text-destructive">{errors.productName.message}</p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="order-details">Características (opcional)</Label>
        <Input
          id="order-details"
          placeholder="ex: 5'8, 6-12lb, carretilha"
          {...register('details')}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="order-price">Preço atual (R$)</Label>
          <Input
            id="order-price"
            inputMode="decimal"
            placeholder="ex: 89,90"
            {...register('price')}
          />
          {errors.price && <p className="text-sm text-destructive">{errors.price.message}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="order-quantity">Etiquetas</Label>
          <Input id="order-quantity" inputMode="numeric" {...register('quantity')} />
          {errors.quantity && <p className="text-sm text-destructive">{errors.quantity.message}</p>}
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="order-price-update">Precisa de reajuste?</Label>
        <Controller
          name="needsPriceUpdate"
          control={control}
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger id="order-price-update" ref={field.ref} onBlur={field.onBlur}>
                <SelectValue placeholder="Escolha" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="no">Não, manter o preço atual</SelectItem>
                <SelectItem value="yes">Sim, aumentar 20%</SelectItem>
              </SelectContent>
            </Select>
          )}
        />
        {errors.needsPriceUpdate && (
          <p className="text-sm text-destructive">{errors.needsPriceUpdate.message}</p>
        )}
      </div>
      <Button id="label-order-submit" type="submit" className="w-full" disabled={isLoading}>
        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} {submitLabel}
      </Button>
    </form>
  )
}
