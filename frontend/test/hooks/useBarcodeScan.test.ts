import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useBarcodeScan } from '@/hooks/useBarcodeScan'
import { camera, deny } from '../helpers/camera'

vi.mock('html5-qrcode', () => import('../helpers/camera'))

const onScan = vi.fn()
const renderScan = () => renderHook(() => useBarcodeScan({ onScan }))

beforeEach(() => {
  camera.reset()
  onScan.mockReset()
})

describe('useBarcodeScan', () => {
  it('liga a câmera, entrega o código lido e desliga', async () => {
    const { result } = renderScan()

    await act(() => result.current.startScan())
    expect(result.current.isScanning).toBe(true)

    act(() => camera.read('789'))
    expect(onScan).toHaveBeenCalledExactlyOnceWith('789')

    await act(() => result.current.stopScan())
    expect(result.current.isScanning).toBe(false)
    expect(camera.active.size).toBe(0)
  })

  it('avisa quando a permissão é negada e permite tentar de novo', async () => {
    camera.askPermission = deny
    const { result } = renderScan()

    await act(() => result.current.startScan())
    expect(result.current.isScanning).toBe(false)
    expect(result.current.cameraError).toMatch('Não foi possível acessar a câmera')

    camera.askPermission = () => Promise.resolve()
    await act(() => result.current.startScan())
    expect(result.current).toMatchObject({ isScanning: true, cameraError: null })
  })

  it('ignora leituras que chegam enquanto a câmera desliga', async () => {
    const { result } = renderScan()
    await act(() => result.current.startScan())

    await act(async () => {
      const stopping = result.current.stopScan()
      camera.read('789')
      await stopping
    })

    expect(onScan).not.toHaveBeenCalled()
  })

  it('desliga a câmera ao sair da tela', async () => {
    const { result, unmount } = renderScan()
    await act(() => result.current.startScan())
    unmount()
    await vi.waitFor(() => expect(camera.active.size).toBe(0))
  })

  it('não deixa a câmera ligada se a pessoa sair antes de dar a permissão', async () => {
    let allow!: () => void
    camera.askPermission = () => new Promise((resolve) => (allow = resolve))
    const { result, unmount } = renderScan()
    let starting: Promise<void>
    act(() => {
      starting = result.current.startScan()
    })

    unmount()
    allow()
    await starting!

    expect(camera.active.size).toBe(0)
  })

  it('tocar duas vezes no botão liga uma câmera só', async () => {
    const { result } = renderScan()
    await act(async () => {
      await Promise.all([result.current.startScan(), result.current.startScan()])
    })
    expect(camera.created).toBe(1)
  })
})
