import { afterEach, beforeEach } from 'vitest'
import { cleanup } from '@testing-library/react'
import { queryClient } from '@/lib/queryClient'

beforeEach(() => {
  localStorage.clear()
  queryClient.clear()
})

afterEach(() => cleanup())

// O jsdom não tem estas funções, usadas pelos menus e seletores do Radix
Element.prototype.hasPointerCapture = () => false
Element.prototype.scrollIntoView = () => {}
