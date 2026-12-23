export const LABEL_NAME_MAX = 20 // letras que cabem em uma linha da etiqueta

// Nome como sai na etiqueta: em maiúsculas e sem acentos. As aspas de polegada viram dois
// apóstrofos, porque as fontes da impressora só têm caracteres simples.
export const toLabelName = (name: string) =>
  name
    .replace(/["“”″]/g, "''")
    .replace(/[‘’′]/g, "'")
    .replace(/[–—]/g, '-')
    .normalize('NFD')
    .toUpperCase()
    .replace(/\\/g, '/')
    .replace(/\s+/g, ' ')
    .replace(/[^ -~]/g, '')
    .trim()
