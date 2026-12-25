import { afterEach, beforeEach } from 'vitest'
import { cleanup } from '@testing-library/react'
import { queryClient } from '@/lib/queryClient'

beforeEach(() => {
  localStorage.clear()
  queryClient.clear()
})

afterEach(() => cleanup())

// O jsdom não tem estas funções, usadas pelos menus e seletores do Radix e pela paginação
Element.prototype.hasPointerCapture = () => false
Element.prototype.scrollIntoView = () => {}
window.scrollTo = () => {}
// Tela de celular, a menos que o teste mude
window.matchMedia = (query) =>
  Object.assign(new EventTarget(), { matches: false, media: query }) as MediaQueryList
