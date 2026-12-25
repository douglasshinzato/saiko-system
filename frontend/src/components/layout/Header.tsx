import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Calculator, ScanBarcode, Tags, Package, LogOut, User, Users, KeyRound } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { usePendingOrders } from '@/hooks/usePendingOrders'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ChangePasswordDialog } from './ChangePasswordDialog'
import { ThemeToggle } from './ThemeToggle'

const navLinks = [
  { to: '/scanner', label: 'Scanner', icon: ScanBarcode, adminOnly: false },
  { to: '/admin/products', label: 'Produtos', icon: Package, adminOnly: false },
  { to: '/label-orders', label: 'Etiquetas', icon: Tags, adminOnly: false },
  { to: '/admin/calculator', label: 'Calculadora', icon: Calculator, adminOnly: true },
  { to: '/admin/users', label: 'Usuários', icon: Users, adminOnly: true },
]

export function Header() {
  const { user, isAdmin, logout } = useAuth()
  const pendingOrders = usePendingOrders(isAdmin)
  const { pathname } = useLocation()
  const [passwordOpen, setPasswordOpen] = useState(false)

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:gap-4">
        {/* Nome: some no celular, onde os ícones do menu ocupam a largura toda */}
        <Link to="/scanner" className="hidden shrink-0 text-lg font-bold tracking-tight sm:block">
          Saiko Pesca
        </Link>

        <Separator orientation="vertical" className="hidden h-5 sm:block" />

        {/* Nav links */}
        <nav className="flex items-center sm:gap-1">
          {navLinks
            .filter((link) => !link.adminOnly || isAdmin)
            .map(({ to, label, icon: Icon }) => {
              const count = to === '/label-orders' ? pendingOrders : 0
              const name = count
                ? `${label} (${count} ${count === 1 ? 'pendente' : 'pendentes'})`
                : label
              return (
                <Link key={to} to={to}>
                  <Button
                    title={name}
                    aria-label={name}
                    variant={pathname.startsWith(to) ? 'secondary' : 'ghost'}
                    size="sm"
                    className="relative gap-2 px-2 sm:px-3"
                  >
                    <Icon className="h-4 w-4" />
                    <span className="hidden lg:inline">{label}</span>
                    {/* Sobre o ícone; ao lado do nome quando ele aparece */}
                    {count > 0 && (
                      <span className="absolute -right-1 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-xs font-semibold leading-none text-primary-foreground lg:static">
                        {count > 99 ? '99+' : count}
                      </span>
                    )}
                  </Button>
                </Link>
              )
            })}
        </nav>

        {/* Spacer */}
        <div className="flex-1" />

        {/* Right side */}
        <div className="flex items-center sm:gap-2">
          <ThemeToggle />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                id="btn-account"
                variant="ghost"
                size="sm"
                className="gap-1 font-normal text-muted-foreground"
                aria-label="Minha conta"
              >
                <User className="h-4 w-4" />
                <span className="hidden max-w-40 truncate sm:inline">{user?.name}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>{user?.name}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setPasswordOpen(true)}>
                <KeyRound className="mr-2 h-4 w-4" /> Alterar senha
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />

          <Button variant="ghost" size="icon" onClick={logout} aria-label="Sair" title="Sair">
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </header>
  )
}
