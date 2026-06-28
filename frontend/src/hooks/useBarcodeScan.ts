import { useCallback, useEffect, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'

export const SCANNER_ELEMENT_ID = 'html5-qr-reader'

interface UseBarcodeScanOptions {
  onScan: (barcode: string) => void
}

export function useBarcodeScan({ onScan }: UseBarcodeScanOptions) {
  const [isScanning, setIsScanning] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const onScanRef = useRef(onScan)

  // Manter referência atualizada do callback sem re-criar o efeito
  useEffect(() => {
    onScanRef.current = onScan
  })

  const startScan = useCallback(async () => {
    setCameraError(null)
    try {
      const scanner = new Html5Qrcode(SCANNER_ELEMENT_ID, { verbose: false })
      scannerRef.current = scanner

      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 280, height: 120 } },
        (decodedText) => {
          onScanRef.current(decodedText)
        },
        undefined,
      )
      setIsScanning(true)
    } catch {
      setCameraError(
        'Não foi possível acessar a câmera. Verifique se você concedeu permissão.',
      )
      scannerRef.current = null
    }
  }, [])

  const stopScan = useCallback(async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop()
        scannerRef.current.clear()
      } catch {
        // ignorar erros de limpeza
      }
      scannerRef.current = null
    }
    setIsScanning(false)
  }, [])

  // Cleanup no unmount
  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {})
        scannerRef.current = null
      }
    }
  }, [])

  return { isScanning, cameraError, startScan, stopScan }
}
