import { Pencil, X } from 'lucide-react'
import { formatDateTime, formatPrice, type LabelOrder } from '@/types/api'
import { RowMenu } from '@/components/RowMenu'
import { Button } from '@/components/ui/button'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { LabelOrderStatusBadge } from './LabelOrderStatusBadge'

interface LabelOrderTableProps {
  orders: LabelOrder[]
  userId?: string // quem está logado, para saber quais pedidos são seus
  isAdmin: boolean
  onComplete: (order: LabelOrder) => void
  onEdit: (order: LabelOrder) => void
  onRedo: (order: LabelOrder) => void
  onCancel: (order: LabelOrder) => void
}

// A lista de pedidos em telas largas; no celular, cada pedido é um LabelOrderCard
export function LabelOrderTable({
  orders,
  userId,
  isAdmin,
  onComplete,
  onEdit,
  onRedo,
  onCancel,
}: LabelOrderTableProps) {
  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Produto</TableHead>
            <TableHead className="text-right">Preço</TableHead>
            <TableHead className="text-right">Etiquetas</TableHead>
            <TableHead>Solicitante</TableHead>
            <TableHead>Pedido em</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>
              <span className="sr-only">Ações</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {orders.map((order) => {
            const isPending = order.status === 'PENDING'
            return (
              <TableRow key={order.id}>
                <TableCell className="break-words">
                  <p className="font-medium">{order.productName}</p>
                  {order.details && (
                    <p className="text-xs text-muted-foreground">{order.details}</p>
                  )}
                  {order.notes && (
                    <p className="text-xs text-muted-foreground">Observações: {order.notes}</p>
                  )}
                  {order.printedAt && (
                    <p className="text-xs text-muted-foreground">
                      Impresso em {formatDateTime(order.printedAt)}
                    </p>
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {order.newPrice && (
                    <s className="mr-2 text-muted-foreground">{formatPrice(order.price)}</s>
                  )}
                  <span className="font-semibold">
                    {formatPrice(order.newPrice ?? order.price)}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{order.quantity}</TableCell>
                <TableCell>{order.requestedBy}</TableCell>
                <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                  {formatDateTime(order.createdAt)}
                </TableCell>
                <TableCell>
                  <LabelOrderStatusBadge status={order.status} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    {isPending && isAdmin && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8"
                        onClick={() => onComplete(order)}
                      >
                        Concluir
                      </Button>
                    )}
                    {!isPending && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8"
                        onClick={() => onRedo(order)}
                      >
                        Refazer
                      </Button>
                    )}
                    {isPending && (
                      <RowMenu label={`Ações do pedido de ${order.productName}`}>
                        {order.userId === userId && (
                          <DropdownMenuItem onSelect={() => onEdit(order)}>
                            <Pencil /> Editar
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive"
                          onSelect={() => onCancel(order)}
                        >
                          <X /> Cancelar
                        </DropdownMenuItem>
                      </RowMenu>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
