import { useCallback, useEffect, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'
import { coverVideo } from '@/lib/cameraPreview'

export const SCANNER_ELEMENT_ID = 'html5-qr-reader'

interface UseBarcodeScanOptions {
  onScan: (barcode: string) => void
}

// O html5-qrcode lança o erro na hora se a câmera ainda não ligou; dentro de uma função async ele é capturado
async function release(scanner: Html5Qrcode) {
  try {
    await scanner.stop()
    scanner.clear()
  } catch {
    // ignorar erros de limpeza
  }
}

export function useBarcodeScan({ onScan }: UseBarcodeScanOptions) {
  const [isScanning, setIsScanning] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  // Câmera em uso. Fica null assim que se pede para parar, mesmo que ela ainda esteja ligando
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const uncoverRef = useRef<(() => void) | null>(null)
  const onScanRef = useRef(onScan)

  // Manter referência atualizada do callback sem re-criar o efeito
  useEffect(() => {
    onScanRef.current = onScan
  })

  const startScan = useCallback(async () => {
    if (scannerRef.current) return
    setCameraError(null)
    let scanner: Html5Qrcode | null = null
    try {
      scanner = new Html5Qrcode(SCANNER_ELEMENT_ID, { verbose: false })
      scannerRef.current = scanner

      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 280, height: 120 } },
        (decodedText) => {
          if (scannerRef.current === scanner) onScanRef.current(decodedText)
        },
        undefined,
      )
      // A pessoa saiu ou cancelou enquanto a câmera ligava
      if (scannerRef.current !== scanner) {
        await release(scanner)
        return
      }
      uncoverRef.current = coverVideo(SCANNER_ELEMENT_ID)
      setIsScanning(true)
    } catch {
      if (scannerRef.current !== scanner) return
      setCameraError('Não foi possível acessar a câmera. Verifique se você concedeu permissão.')
      scannerRef.current = null
    }
  }, [])

  const stopScan = useCallback(async () => {
    const scanner = scannerRef.current
    scannerRef.current = null
    uncoverRef.current?.()
    uncoverRef.current = null
    if (scanner) await release(scanner)
    setIsScanning(false)
  }, [])

  // Cleanup no unmount
  useEffect(() => {
    return () => {
      const scanner = scannerRef.current
      scannerRef.current = null
      uncoverRef.current?.()
      uncoverRef.current = null
      if (scanner) void release(scanner)
    }
  }, [])

  return { isScanning, cameraError, startScan, stopScan }
}
