import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ScanBarcode, Search, X, Package, AlertCircle } from 'lucide-react'
import { api } from '@/lib/api'
import { DISCOUNTS, applyDiscount, formatDiscount } from '@/lib/discount'
import { type LookupResult, formatPrice, formatSkuName } from '@/types/api'
import { useBarcodeScan, SCANNER_ELEMENT_ID } from '@/hooks/useBarcodeScan'
import { OrderLabelButton } from '@/components/labels/OrderLabelButton'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'

export default function ScannerPage() {
  const [scannedCode, setScannedCode] = useState<string | null>(null)
  const [manualInput, setManualInput] = useState('')

  const { isScanning, cameraError, startScan, stopScan } = useBarcodeScan({ onScan: lookup })

  const {
    data: result,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<LookupResult>({
    queryKey: ['lookup', scannedCode],
    queryFn: () => api.get<LookupResult>(`/lookup/${encodeURIComponent(scannedCode!)}`),
    enabled: !!scannedCode,
    retry: false,
    // Cada consulta busca o preço atual, sem reaproveitar o resultado de um scan anterior
    staleTime: 0,
    gcTime: 0,
  })

  // Sem nenhum desconto, os três preços seriam iguais ao preço base
  const hasDiscount = !!result && DISCOUNTS.some(({ key }) => Number(result.sku.product[key]) > 0)

  function lookup(code: string) {
    stopScan()
    // Repetir o código não muda a queryKey, então é preciso pedir o preço atual de novo
    if (code === scannedCode) refetch()
    else setScannedCode(code)
  }

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault()
    const code = manualInput.trim()
    if (!code) return
    lookup(code)
    setManualInput('')
  }

  function handleReset() {
    setScannedCode(null)
    setManualInput('')
  }

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight">Scanner de Produtos</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Escaneie o código de barras ou digite manualmente
        </p>
      </div>

      {/* Scanner de câmera */}
      <Card>
        <CardContent className="pt-6 space-y-4">
          {/* Área do vídeo — html5-qrcode monta o vídeo aqui */}
          <div id={SCANNER_ELEMENT_ID} className="w-full overflow-hidden rounded-lg" />

          {cameraError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{cameraError}</AlertDescription>
            </Alert>
          )}

          <div className="flex gap-2">
            {!isScanning ? (
              <Button id="btn-start-scan" className="flex-1 gap-2" onClick={startScan}>
                <ScanBarcode className="h-4 w-4" /> Escanear
              </Button>
            ) : (
              <Button
                id="btn-stop-scan"
                variant="secondary"
                className="flex-1 gap-2"
                onClick={stopScan}
              >
                <X className="h-4 w-4" /> Parar câmera
              </Button>
            )}
            {scannedCode && (
              <Button id="btn-reset" variant="outline" onClick={handleReset}>
                Novo scan
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Input manual */}
      <form id="manual-lookup-form" onSubmit={handleManualSubmit} className="flex gap-2">
        <Input
          id="manual-barcode-input"
          placeholder="Ou digite o código de barras…"
          value={manualInput}
          onChange={(e) => setManualInput(e.target.value)}
        />
        <Button id="btn-manual-submit" type="submit" size="icon" variant="secondary">
          <Search className="h-4 w-4" />
        </Button>
      </form>

      {/* Resultado */}
      {scannedCode && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            Código: <span className="font-mono">{scannedCode}</span>
          </p>

          {isLoading && (
            <Card>
              <CardContent className="pt-6 space-y-3">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-8 w-1/3" />
              </CardContent>
            </Card>
          )}

          {isError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                {(error as Error)?.message ?? 'Produto não encontrado para este código.'}
              </AlertDescription>
            </Alert>
          )}

          {result && (
            <Card className="bg-card/50 p-5 space-y-4 shadow-md border-primary/30">
              <div>
                <CardTitle className="text-xl font-bold leading-tight">
                  {formatSkuName(result.sku.product.name, result.sku.description)}
                </CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  {result.sku.product.brand}, {result.sku.product.category}
                </p>
                {result.sku.sku && (
                  <p className="text-xs text-muted-foreground font-medium mt-1">
                    SKU: {result.sku.sku}
                  </p>
                )}
              </div>

              <div className="border-t border-border/80 pt-3 flex items-center justify-between">
                <span className="text-sm font-medium text-muted-foreground">Preço base</span>
                <span className="text-3xl font-extrabold tracking-tight text-primary">
                  {formatPrice(result.sku.price)}
                </span>
              </div>

              {hasDiscount && (
                <dl className="space-y-2">
                  {DISCOUNTS.map(({ key, label }) => {
                    const discount = Number(result.sku.product[key])
                    return (
                      <div key={key} className="flex items-baseline justify-between gap-3">
                        <dt className="text-sm text-muted-foreground">
                          {label}
                          {discount > 0 && ` (−${formatDiscount(result.sku.product[key])}%)`}
                        </dt>
                        <dd className="text-lg font-semibold tabular-nums">
                          {formatPrice(applyDiscount(Number(result.sku.price), discount))}
                        </dd>
                      </div>
                    )
                  })}
                </dl>
              )}

              <OrderLabelButton skuId={result.sku.id} />
              <Button asChild variant="outline" className="w-full gap-2">
                <Link to={`/admin/products/${result.sku.product.id}/skus`}>
                  <Package className="h-4 w-4" /> Ver produto
                </Link>
              </Button>
            </Card>
          )}
        </div>
      )}

      {/* Estado vazio */}
      {!scannedCode && (
        <div className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground">
          <Package className="h-10 w-10 opacity-30" />
          <p className="text-sm">
            Clique em "Escanear" ou use o campo acima para consultar um produto.
          </p>
        </div>
      )}
    </div>
  )
}
