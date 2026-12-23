export const collapseSpaces = (text: string) => text.replace(/\s+/g, ' ').trim()

// "Linha  Náilon" e "linha nailon" são o mesmo texto para a comparação de duplicados
export const normalize = (text: string) =>
  collapseSpaces(text.normalize('NFD').replace(/\p{M}/gu, '')).toLowerCase()
