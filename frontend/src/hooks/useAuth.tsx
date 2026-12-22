import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, setUnauthorizedHandler } from '../lib/api'
import { queryClient } from '../lib/queryClient'

interface JwtPayload {
  id: string
  name: string
  role: 'ADMIN' | 'COLABORADOR'
}

interface AuthContextValue {
  user: JwtPayload | null
  token: string | null
  isAuthenticated: boolean
  isAdmin: boolean
  isLoadingUser: boolean
  login: (token: string) => void
  logout: () => void
}

const TOKEN_KEY = 'saiko-token'

function parseToken(token: string): JwtPayload | null {
  try {
    // O payload é base64url com texto UTF-8; atob sozinho quebra nomes com acento
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes)) as JwtPayload
  } catch {
    return null
  }
}

function loadFromStorage(): { token: string | null; user: JwtPayload | null } {
  const token = localStorage.getItem(TOKEN_KEY)
  if (!token) return { token: null, user: null }
  const user = parseToken(token)
  if (!user) {
    localStorage.removeItem(TOKEN_KEY)
    return { token: null, user: null }
  }
  return { token, user }
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [{ token, user: tokenUser }, setAuth] = useState(loadFromStorage)

  const login = useCallback((newToken: string) => {
    const newUser = parseToken(newToken)
    if (!newUser) return
    localStorage.setItem(TOKEN_KEY, newToken)
    setAuth({ token: newToken, user: newUser })
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    queryClient.clear()
    setAuth({ token: null, user: null })
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout()
      toast.error('Sua sessão expirou. Entre novamente.')
    })
    return () => setUnauthorizedHandler(null)
  }, [logout])

  // O token guarda os dados do momento do login; nome e papel atuais vêm da API
  const { data: currentUser, isLoading: isLoadingUser } = useQuery<JwtPayload>({
    queryKey: ['me', token],
    queryFn: () => api.get<JwtPayload>('/auth/me'),
    enabled: !!token,
    staleTime: 0,
  })
  const user = currentUser ?? tokenUser

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isAuthenticated: !!user,
      isAdmin: user?.role === 'ADMIN',
      isLoadingUser,
      login,
      logout,
    }),
    [user, token, isLoadingUser, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider')
  return context
}
