import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

export function ProtectedRoute() {
  const { isAuthenticated } = useAuth()
  if (!isAuthenticated) return <Navigate to="/login" replace />
  return <Outlet />
}

export function AdminRoute() {
  const { isAuthenticated, isAdmin, isLoadingUser } = useAuth()
  if (!isAuthenticated) return <Navigate to="/login" replace />
  // O papel no token pode estar desatualizado; espera a API antes de redirecionar
  if (!isAdmin && isLoadingUser) return null
  if (!isAdmin) return <Navigate to="/scanner" replace />
  return <Outlet />
}

export function PublicOnlyRoute() {
  const { isAuthenticated } = useAuth()
  if (isAuthenticated) return <Navigate to="/scanner" replace />
  return <Outlet />
}
