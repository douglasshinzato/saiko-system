import { describe, expect, it } from 'vitest'
import { toLabelName } from '@/lib/labelText'

describe('toLabelName', () => {
  it.each([
    ['Deep Thunder', 'DEEP THUNDER'],
    [' Linha  Trançada ', 'LINHA TRANCADA'],
    ['Vara 5\'8" Ação', "VARA 5'8'' ACAO"],
    ['Isca “X” – 5″', "ISCA ''X'' - 5''"],
    ['A\\B 🎣', 'A/B'],
    ['🎣', ''],
  ])('%s → %s', (name, expected) => {
    expect(toLabelName(name)).toBe(expected)
  })

  it('só devolve caracteres que a API aceita', () => {
    const everything = Array.from({ length: 0x2100 }, (_, i) => String.fromCharCode(i)).join('')
    expect(toLabelName(everything)).toMatch(/^[ !#-[\]-~]*$/)
  })
})
