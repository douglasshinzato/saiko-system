import { lazy, Suspense } from 'react'
import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom'
import { AdminRoute, ProtectedRoute, PublicOnlyRoute } from './guards'
import { RouteError } from './RouteError'
import { Layout } from '@/components/layout/Layout'

// Lazy loading para reduzir bundle inicial
const LoginPage = lazy(() => import('../pages/LoginPage'))
const ScannerPage = lazy(() => import('../pages/ScannerPage'))
const LabelOrdersPage = lazy(() => import('../pages/LabelOrdersPage'))
const ProductsPage = lazy(() => import('../pages/admin/ProductsPage'))
const SkusPage = lazy(() => import('../pages/admin/SkusPage'))
const SkuPage = lazy(() => import('../pages/admin/SkuPage'))
const BarcodesPage = lazy(() => import('../pages/admin/BarcodesPage'))
const CalculatorPage = lazy(() => import('../pages/admin/CalculatorPage'))
const UsersPage = lazy(() => import('../pages/admin/UsersPage'))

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

const routes: RouteObject[] = [
  // Rotas públicas (só acessíveis sem login)
  {
    element: <PublicOnlyRoute />,
    children: [{ path: '/login', element: withSuspense(LoginPage) }],
  },

  // Rotas protegidas — envoltas no Layout com Header
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <Layout />,
        children: [
          { path: '/scanner', element: withSuspense(ScannerPage) },
          { path: '/label-orders', element: withSuspense(LabelOrdersPage) },
          // Colaboradores só consultam: as telas escondem as ações e a API as recusa
          { path: '/admin/products', element: withSuspense(ProductsPage) },
          { path: '/admin/products/:productId/skus', element: withSuspense(SkusPage) },
          { path: '/admin/skus/:skuId', element: withSuspense(SkuPage) },
          { path: '/admin/skus/:skuId/barcodes', element: withSuspense(BarcodesPage) },
        ],
      },
    ],
  },

  // Rotas de admin — envoltas no Layout com Header
  {
    element: <AdminRoute />,
    children: [
      {
        element: <Layout />,
        children: [
          { path: '/admin/calculator', element: withSuspense(CalculatorPage) },
          { path: '/admin/users', element: withSuspense(UsersPage) },
        ],
      },
    ],
  },

  // Fallback — guards redirecionam para login ou scanner conforme auth
  { path: '/', element: <Navigate to="/scanner" replace /> },
  { path: '*', element: <Navigate to="/scanner" replace /> },
]

// Um erro em qualquer tela mostra o RouteError
export const router = createBrowserRouter([{ errorElement: <RouteError />, children: routes }])
