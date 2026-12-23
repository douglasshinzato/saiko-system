import { useEffect } from 'react'
import { useRouteError } from 'react-router-dom'
import { TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'

// Substitui a tela de erro do React Router, em inglês. O caso mais comum é o app ter sido
// atualizado enquanto estava aberto: os arquivos antigos somem, e recarregar resolve.
export function RouteError() {
  const error = useRouteError()
  useEffect(() => console.error(error), [error])

  return (
    <div
      role="alert"
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center text-foreground"
    >
      <TriangleAlert className="h-10 w-10 text-destructive" />
      <h1 className="text-2xl font-bold tracking-tight">Não foi possível abrir esta tela</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        O Saiko pode ter sido atualizado ou a conexão pode ter falhado. Recarregue a página para
        tentar de novo.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => window.location.reload()}>Recarregar</Button>
        <Button variant="outline" onClick={() => window.location.assign('/scanner')}>
          Ir para o scanner
        </Button>
      </div>
    </div>
  )
}
