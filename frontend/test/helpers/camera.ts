// Substitui o html5-qrcode nos testes. Uso: vi.mock('html5-qrcode', () => import('../helpers/camera'))
type OnDecode = (text: string) => void

const allow = (): Promise<void> => Promise.resolve()

export const deny = (): Promise<void> => Promise.reject(new Error('NotAllowedError'))

export const camera = {
  // Controla quando (e se) a permissão da câmera é dada
  askPermission: allow,
  // Câmeras ligadas neste momento
  active: new Set<Html5Qrcode>(),
  created: 0,
  read(code: string) {
    for (const scanner of [...camera.active]) scanner.onDecode?.(code)
  },
  reset() {
    camera.askPermission = allow
    camera.active.clear()
    camera.created = 0
  },
}

export class Html5Qrcode {
  onDecode?: OnDecode

  constructor() {
    camera.created++
  }

  async start(_camera: unknown, _config: unknown, onDecode: OnDecode) {
    await camera.askPermission()
    this.onDecode = onDecode
    camera.active.add(this)
  }

  // Como na biblioteca real: parar uma câmera que ainda não ligou lança o erro na hora, fora da Promise
  stop(): Promise<void> {
    if (!camera.active.has(this)) throw 'Cannot stop, scanner is not running or paused.'
    return Promise.resolve().then(() => {
      camera.active.delete(this)
    })
  }

  clear() {}
}
