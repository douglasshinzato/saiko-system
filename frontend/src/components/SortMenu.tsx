import { ArrowUpDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export function SortMenu<T extends string>({
  id,
  labels,
  value,
  onChange,
}: {
  id: string
  labels: Record<T, string>
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div className="flex justify-end">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button id={id} variant="outline" size="sm" className="gap-2">
            <ArrowUpDown className="h-4 w-4" /> Ordenar: {labels[value]}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto">
          <DropdownMenuRadioGroup value={value} onValueChange={(next) => onChange(next as T)}>
            {Object.entries<string>(labels).map(([option, label]) => (
              <DropdownMenuRadioItem key={option} value={option}>
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
