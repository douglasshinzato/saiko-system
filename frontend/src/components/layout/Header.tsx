import { Link, useLocation } from 'react-router-dom'
import { ScanBarcode, Package, LogOut, User } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { ThemeToggle } from './ThemeToggle'
import { cn } from '@/lib/utils'

const navLinks = [
  { to: '/scanner', label: 'Scanner', icon: ScanBarcode, adminOnly: false },
  { to: '/admin/products', label: 'Produtos', icon: Package, adminOnly: true },
]

export function Header() {
  const { user, isAdmin, logout } = useAuth()
  const { pathname } = useLocation()

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-4">
        {/* Logo */}
        <Link to="/scanner" className="flex items-center gap-2 font-bold text-lg tracking-tight">
          <ScanBarcode className="h-5 w-5 text-primary" />
          <span>Saiko</span>
        </Link>

        <Separator orientation="vertical" className="h-5" />

        {/* Nav links */}
        <nav className="flex items-center gap-1">
          {navLinks
            .filter((link) => !link.adminOnly || isAdmin)
            .map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to}>
                <Button
                  variant={pathname.startsWith(to) ? 'secondary' : 'ghost'}
                  size="sm"
                  className="gap-2"
                >
                  <Icon className="h-4 w-4" />
                  <span className="hidden sm:inline">{label}</span>
                </Button>
              </Link>
            ))}
        </nav>

        {/* Spacer */}
        <div className="flex-1" />

        {/* Right side */}
        <div className="flex items-center gap-2">
          <ThemeToggle />

          <div className={cn('flex items-center gap-1 text-sm text-muted-foreground')}>
            <User className="h-4 w-4" />
            <span className="hidden sm:inline">{user?.name}</span>
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={logout}
            aria-label="Sair"
            title="Sair"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </header>
  )
}
