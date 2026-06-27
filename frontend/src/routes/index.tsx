import { createBrowserRouter } from 'react-router-dom'
import { AdminRoute, ProtectedRoute, PublicOnlyRoute } from './guards'
import { lazy, Suspense } from 'react'

// Lazy loading para reduzir bundle inicial
const LoginPage = lazy(() => import('../pages/LoginPage'))
const ScannerPage = lazy(() => import('../pages/ScannerPage'))
const ProductsPage = lazy(() => import('../pages/admin/ProductsPage'))
const SkusPage = lazy(() => import('../pages/admin/SkusPage'))
const BarcodesPage = lazy(() => import('../pages/admin/BarcodesPage'))

function Loading() {
  return (
    <div className="flex h-screen items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
    </div>
  )
}

function withSuspense(Component: React.ComponentType) {
  return (
    <Suspense fallback={<Loading />}>
      <Component />
    </Suspense>
  )
}

export const router = createBrowserRouter([
  // Rotas públicas (só acessíveis sem login)
  {
    element: <PublicOnlyRoute />,
    children: [
      { path: '/login', element: withSuspense(LoginPage) },
    ],
  },
  // Rotas protegidas (qualquer usuário autenticado)
  {
    element: <ProtectedRoute />,
    children: [
      { path: '/scanner', element: withSuspense(ScannerPage) },
    ],
  },
  // Rotas de admin
  {
    element: <AdminRoute />,
    children: [
      { path: '/admin/products', element: withSuspense(ProductsPage) },
      { path: '/admin/products/:productId/skus', element: withSuspense(SkusPage) },
      { path: '/admin/skus/:skuId/barcodes', element: withSuspense(BarcodesPage) },
    ],
  },
  // Fallback
  { path: '/', element: <LoginPage /> },
  { path: '*', element: <LoginPage /> },
])
