import { afterEach, expect, it, vi } from 'vitest'
import { coverVideo } from '@/lib/cameraPreview'

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

it('cobre o vídeo com a imagem da câmera, abaixo da moldura, até ser encerrado', async () => {
  const drawImage = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage,
  } as unknown as null)
  const container = document.createElement('div')
  container.id = 'reader'
  document.body.append(container)
  container.innerHTML = '<video></video><div id="qr-shaded-region"></div>'
  const video = container.querySelector('video')!
  Object.defineProperties(video, { videoWidth: { value: 640 }, videoHeight: { value: 480 } })

  const stop = coverVideo('reader')

  expect([...container.children].map((el) => el.tagName)).toEqual(['VIDEO', 'CANVAS', 'DIV'])
  expect(container.querySelector('canvas')).toMatchObject({ width: 640, height: 480 })
  await vi.waitFor(() => expect(drawImage.mock.calls.length).toBeGreaterThan(1))

  stop()
  const frames = drawImage.mock.calls.length
  await new Promise((resolve) => setTimeout(resolve, 60))
  expect(drawImage).toHaveBeenCalledTimes(frames)
  expect(container.querySelector('canvas')).toBeNull()
})
