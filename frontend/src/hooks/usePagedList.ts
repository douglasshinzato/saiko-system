import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { api } from '@/lib/api'

const SEARCH_DELAY_MS = 300

interface Options {
  /** Parâmetros enviados à API além da página e da busca. */
  filters?: Record<string, string>
  staleTime?: number
}

// Lista paginada com busca no servidor. A página, a busca e os filtros ficam na URL, para o
// "voltar" do navegador retornar ao mesmo ponto da lista.
export function usePagedList<T extends { totalPages: number }>(
  resource: string,
  { filters = {}, staleTime }: Options = {},
) {
  const [params, setParams] = useSearchParams()
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1)
  const search = params.get('search') ?? ''
  const [searchInput, setSearchInput] = useState(search)

  const updateParams = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }
  const goTo = (nextPage: number) => updateParams({ page: nextPage > 1 ? String(nextPage) : '' })

  // Espera uma pausa na digitação, para não consultar o servidor a cada letra
  useEffect(() => {
    const term = searchInput.trim()
    if (term === search) return
    const timer = setTimeout(() => updateParams({ search: term, page: '' }), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  })

  const { data, isLoading, isPlaceholderData, error } = useQuery<T>({
    queryKey: [resource, { page, search, ...filters }],
    queryFn: () =>
      api.get<T>(`/${resource}?${new URLSearchParams({ page: String(page), search, ...filters })}`),
    placeholderData: keepPreviousData, // mantém a lista na tela enquanto a próxima carrega
    ...(staleTime !== undefined && { staleTime }), // undefined anularia o padrão do queryClient
  })

  // Tirar o último item da última página deixa a página atual vazia
  const lastPage = Math.max(1, data?.totalPages ?? 1)
  useEffect(() => {
    if (data && !isPlaceholderData && page > lastPage) goTo(lastPage)
  })

  return {
    data,
    isLoading,
    error,
    page,
    search,
    searchInput,
    setSearchInput,
    // Os botões ficam no fim da lista; a página nova começa a ser lida pelo topo
    changePage: (nextPage: number) => {
      goTo(nextPage)
      window.scrollTo(0, 0)
    },
    setFilter: (name: string, value: string) => updateParams({ [name]: value, page: '' }),
    // Volta ao começo da lista, sem busca nem filtros
    reset: () => {
      setSearchInput('')
      setParams({}, { replace: true })
    },
  }
}
