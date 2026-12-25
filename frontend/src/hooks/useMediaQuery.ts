import { useSyncExternalStore } from 'react'

// Para trocar de componente conforme a tela. Quando basta mudar o estilo, use as classes do Tailwind.
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query)
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
  )
}
