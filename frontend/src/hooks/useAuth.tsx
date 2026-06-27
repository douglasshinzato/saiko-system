import { createContext, useCallback, useContext, useMemo, useState } from 'react'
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
  login: (token: string) => void
  logout: () => void
}

const TOKEN_KEY = 'saiko-token'

function parseToken(token: string): JwtPayload | null {
  try {
    const payload = token.split('.')[1]
    return JSON.parse(atob(payload)) as JwtPayload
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
  const [{ token, user }, setAuth] = useState(loadFromStorage)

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

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isAuthenticated: !!user,
      isAdmin: user?.role === 'ADMIN',
      login,
      logout,
    }),
    [user, token, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider')
  return context
}
