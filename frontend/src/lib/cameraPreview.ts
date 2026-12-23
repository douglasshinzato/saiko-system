// O iPhone pode desenhar os controles do player (pausa, tela cheia, som) por cima do vídeo da câmera,
// e a página não tem como desligá-los. Por isso, cobre o vídeo com um canvas que repete a imagem.
// Devolve a função que encerra a cópia.
export function coverVideo(containerId: string): () => void {
  const video = document.querySelector<HTMLVideoElement>(`#${containerId} video`)
  if (!video) return () => {}

  const canvas = document.createElement('canvas')
  canvas.dataset.cameraPreview = ''
  const context = canvas.getContext('2d')
  if (!context) return () => {}
  video.after(canvas) // antes da moldura, que precisa ficar por cima

  let frame = 0
  const paint = () => {
    if (video.videoWidth) {
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
      }
      context.drawImage(video, 0, 0)
    }
    frame = requestAnimationFrame(paint)
  }
  paint()

  return () => {
    cancelAnimationFrame(frame)
    canvas.remove()
  }
}
