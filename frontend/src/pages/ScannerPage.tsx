import { useState, useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ScanBarcode, Search, X, Package, AlertCircle } from 'lucide-react'
import { api } from '@/lib/api'
import { type LookupResult, formatPrice } from '@/types/api'
import { useBarcodeScan, SCANNER_ELEMENT_ID } from '@/hooks/useBarcodeScan'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'

export default function ScannerPage() {
  const [scannedCode, setScannedCode] = useState<string | null>(null)
  const [manualInput, setManualInput] = useState('')

  const handleScan = useCallback(
    (barcode: string) => {
      if (barcode === scannedCode) return
      setScannedCode(barcode)
      stopScan()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scannedCode],
  )

  const { isScanning, cameraError, startScan, stopScan } = useBarcodeScan({ onScan: handleScan })

  const {
    data: result,
    isLoading,
    isError,
    error,
  } = useQuery<LookupResult>({
    queryKey: ['lookup', scannedCode],
    queryFn: () => api.get<LookupResult>(`/lookup/${scannedCode}`),
    enabled: !!scannedCode,
    retry: false,
  })

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault()
    const code = manualInput.trim()
    if (!code) return
    if (isScanning) stopScan()
    setScannedCode(code)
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
                <div className="flex items-center gap-2 flex-wrap">
                  {result.sku.product.category && (
                    <Badge variant="secondary" className="text-[9px] px-2 py-0.5 font-bold uppercase tracking-wider">
                      {result.sku.product.category}
                    </Badge>
                  )}
                  {result.sku.product.brand && (
                    <Badge variant="outline" className="text-[9px] px-2 py-0.5 border-border">
                      Marca: {result.sku.product.brand}
                    </Badge>
                  )}
                </div>
                <CardTitle className="text-xl font-bold mt-2 leading-tight">
                  {result.sku.product.name}
                </CardTitle>
                {result.sku.sku && (
                  <p className="text-xs text-muted-foreground font-medium mt-1">SKU: {result.sku.sku}</p>
                )}
              </div>

              {result.sku.description && (
                <CardDescription className="border-t border-border/80 pt-3">
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {result.sku.description}
                  </p>
                </CardDescription>
              )}

              <div className="border-t border-border/80 pt-3 flex items-center justify-between">
                <span className="text-sm font-medium text-muted-foreground">Preço</span>
                <span className="text-3xl font-extrabold tracking-tight text-primary">
                  {formatPrice(result.sku.price)}
                </span>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Estado vazio */}
      {!scannedCode && (
        <div className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground">
          <Package className="h-10 w-10 opacity-30" />
          <p className="text-sm">Clique em "Escanear" ou use o campo acima para consultar um produto.</p>
        </div>
      )}
    </div>
  )
}
