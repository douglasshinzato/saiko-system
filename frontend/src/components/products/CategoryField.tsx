import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

// O espaço no início não colide com uma categoria: elas são salvas sem espaços em volta
const NEW_CATEGORY = ' nova'

// Lista das categorias já usadas, com a opção de digitar uma nova
export function CategoryField({
  value,
  onChange,
  error,
}: {
  value: string
  onChange: (category: string) => void
  error?: string
}) {
  const [initialCategory] = useState(value)
  const [isNew, setIsNew] = useState(false)
  const { data = [] } = useQuery<string[]>({
    queryKey: ['products', 'categories'],
    queryFn: () => api.get<string[]>('/products/categories'),
  })
  // A categoria atual do produto aparece mesmo antes de a lista carregar
  const categories =
    !initialCategory || data.includes(initialCategory) ? data : [initialCategory, ...data]

  const handleSelect = (selected: string) => {
    setIsNew(selected === NEW_CATEGORY)
    onChange(selected === NEW_CATEGORY ? '' : selected)
  }

  return (
    <div className="space-y-2">
      <Label htmlFor="product-category">Categoria</Label>
      <Select value={isNew ? NEW_CATEGORY : value} onValueChange={handleSelect}>
        <SelectTrigger id="product-category" className="w-full">
          <SelectValue placeholder="Escolha uma categoria" />
        </SelectTrigger>
        <SelectContent>
          {categories.map((category) => (
            <SelectItem key={category} value={category}>
              {category}
            </SelectItem>
          ))}
          {categories.length > 0 && <SelectSeparator />}
          <SelectItem value={NEW_CATEGORY}>Nova categoria…</SelectItem>
        </SelectContent>
      </Select>
      {isNew && (
        <Input
          id="product-new-category"
          aria-label="Nome da nova categoria"
          placeholder="Nome da nova categoria"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
