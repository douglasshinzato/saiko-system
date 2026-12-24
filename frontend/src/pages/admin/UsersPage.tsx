import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Plus, Pencil, Trash2, KeyRound, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/hooks/useAuth'
import { api, ApiError } from '@/lib/api'
import type { User } from '@/types/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'

const roleLabels: Record<User['role'], string> = {
  ADMIN: 'Administrador',
  COLABORADOR: 'Colaborador',
}

const passwordSchema = z.object({
  password: z.string().min(6, 'Use ao menos 6 caracteres'),
})

const editUserSchema = z.object({
  name: z.string().trim().min(1, 'Obrigatório'),
  username: z.string().trim().min(3, 'Use ao menos 3 caracteres'),
  role: z.enum(['ADMIN', 'COLABORADOR']),
  password: z.string().optional(),
})

const createUserSchema = editUserSchema.extend(passwordSchema.shape)

type PasswordFormData = z.infer<typeof passwordSchema>
type UserFormData = Pick<User, 'name' | 'username' | 'role'> & { password?: string }

// A senha fica visível de propósito: o admin precisa repassá-la ao colaborador
function PasswordInput(props: React.ComponentProps<typeof Input>) {
  return (
    <Input
      id="user-password"
      type="text"
      autoComplete="off"
      autoCapitalize="none"
      spellCheck={false}
      {...props}
    />
  )
}

function UserForm({
  user,
  isSelf = false,
  onSubmit,
  isLoading,
}: {
  user?: User
  isSelf?: boolean
  onSubmit: (data: UserFormData) => void
  isLoading: boolean
}) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<UserFormData>({
    resolver: zodResolver(user ? editUserSchema : createUserSchema),
    defaultValues: {
      name: user?.name ?? '',
      username: user?.username ?? '',
      role: user?.role ?? 'COLABORADOR',
    },
  })

  return (
    <form id="user-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="user-name">Nome</Label>
        <Input id="user-name" autoComplete="off" {...register('name')} />
        {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="user-username">Usuário (para entrar)</Label>
        <Input
          id="user-username"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          {...register('username')}
        />
        {errors.username && <p className="text-sm text-destructive">{errors.username.message}</p>}
      </div>
      {!user && (
        <div className="space-y-2">
          <Label htmlFor="user-password">Senha inicial</Label>
          <PasswordInput {...register('password')} />
          {errors.password && <p className="text-sm text-destructive">{errors.password.message}</p>}
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="user-role">Papel</Label>
        <Controller
          control={control}
          name="role"
          render={({ field }) => (
            <Select
              value={field.value}
              onValueChange={field.onChange}
              disabled={isSelf || user?.isInitial}
            >
              <SelectTrigger
                id="user-role"
                className="w-full"
                ref={field.ref}
                onBlur={field.onBlur}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="COLABORADOR">{roleLabels.COLABORADOR}</SelectItem>
                <SelectItem value="ADMIN">{roleLabels.ADMIN}</SelectItem>
              </SelectContent>
            </Select>
          )}
        />
        {(isSelf || user?.isInitial) && (
          <p className="text-sm text-muted-foreground">
            {user?.isInitial
              ? 'A conta inicial é sempre administradora.'
              : 'Você não pode alterar o seu próprio papel.'}
          </p>
        )}
      </div>
      <Button id="user-form-submit" type="submit" className="w-full" disabled={isLoading}>
        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Salvar
      </Button>
    </form>
  )
}

function ResetPasswordForm({
  onSubmit,
  isLoading,
}: {
  onSubmit: (data: PasswordFormData) => void
  isLoading: boolean
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PasswordFormData>({
    resolver: zodResolver(passwordSchema),
  })

  return (
    <form id="reset-password-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="user-password">Nova senha</Label>
        <PasswordInput {...register('password')} />
        {errors.password && <p className="text-sm text-destructive">{errors.password.message}</p>}
      </div>
      <Button id="reset-password-submit" type="submit" className="w-full" disabled={isLoading}>
        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Redefinir senha
      </Button>
    </form>
  )
}

export default function UsersPage() {
  const { user: currentUser } = useAuth()
  const queryClient = useQueryClient()
  const [createOpen, setCreateOpen] = useState(false)
  const [editUser, setEditUser] = useState<User | null>(null)
  const [resetUser, setResetUser] = useState<User | null>(null)

  const { data: users, isLoading } = useQuery<User[]>({
    queryKey: ['users'],
    queryFn: () => api.get<User[]>('/users'),
  })

  const createMutation = useMutation({
    mutationFn: (data: UserFormData) => api.post<User>('/users', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      toast.success('Usuário criado!')
      setCreateOpen(false)
    },
    onError: (e: ApiError) => toast.error(e.message),
  })

  const updateMutation = useMutation({
    mutationFn: (data: UserFormData) => api.put<User>(`/users/${editUser!.id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      queryClient.invalidateQueries({ queryKey: ['me'] }) // o cabeçalho exibe o nome de quem está logado
      toast.success('Usuário atualizado!')
      setEditUser(null)
    },
    onError: (e: ApiError) => toast.error(e.message),
  })

  const resetMutation = useMutation({
    mutationFn: (data: PasswordFormData) => api.put<User>(`/users/${resetUser!.id}`, data),
    onSuccess: () => {
      toast.success('Senha redefinida!')
      setResetUser(null)
    },
    onError: (e: ApiError) => toast.error(e.message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/users/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      toast.success('Usuário excluído.')
    },
    onError: (e: ApiError) => toast.error(e.message),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Usuários</h1>
          <p className="text-sm text-muted-foreground">Gerencie as contas e os papéis da equipe</p>
        </div>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button id="btn-new-user" className="gap-2 shrink-0">
              <Plus className="h-4 w-4" /> Novo Usuário
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Novo Usuário</DialogTitle>
              <DialogDescription>
                A pessoa pode trocar a senha inicial depois de entrar.
              </DialogDescription>
            </DialogHeader>
            <UserForm onSubmit={createMutation.mutate} isLoading={createMutation.isPending} />
          </DialogContent>
        </Dialog>
      </div>

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead className="hidden sm:table-cell">Papel</TableHead>
              <TableHead className="hidden sm:table-cell">Criado em</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading &&
              Array.from({ length: 3 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell>
                    <Skeleton className="h-4 w-32" />
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Skeleton className="h-4 w-20" />
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Skeleton className="h-4 w-24" />
                  </TableCell>
                  <TableCell />
                </TableRow>
              ))}
            {users?.map((user) => {
              const isSelf = user.id === currentUser?.id
              return (
                <TableRow key={user.id}>
                  <TableCell className="whitespace-normal">
                    <div className="font-medium">
                      {user.name}
                      {isSelf && <span className="font-normal text-muted-foreground"> (você)</span>}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {user.username}
                      {user.isInitial && ' · conta inicial'}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground sm:hidden">
                      {roleLabels[user.role]}
                    </div>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Badge variant={user.role === 'ADMIN' ? 'default' : 'outline'}>
                      {roleLabels[user.role]}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell text-muted-foreground text-sm">
                    {new Date(user.createdAt).toLocaleDateString('pt-BR')}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button
                        id={`btn-edit-user-${user.id}`}
                        variant="ghost"
                        size="icon"
                        title="Editar"
                        aria-label={`Editar ${user.name}`}
                        onClick={() => setEditUser(user)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      {!isSelf && (
                        <>
                          <Button
                            id={`btn-reset-user-${user.id}`}
                            variant="ghost"
                            size="icon"
                            title="Redefinir senha"
                            aria-label={`Redefinir senha de ${user.name}`}
                            onClick={() => setResetUser(user)}
                          >
                            <KeyRound className="h-4 w-4" />
                          </Button>
                          {!user.isInitial && (
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  id={`btn-delete-user-${user.id}`}
                                  variant="ghost"
                                  size="icon"
                                  title="Excluir"
                                  aria-label={`Excluir ${user.name}`}
                                  className="text-destructive hover:text-destructive"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Excluir usuário?</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    <strong>{user.name}</strong> perderá o acesso imediatamente.
                                    Esta ação não pode ser desfeita.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                  <AlertDialogAction
                                    variant="destructive"
                                    onClick={() => deleteMutation.mutate(user.id)}
                                  >
                                    Excluir
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          )}
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!editUser} onOpenChange={(o) => !o && setEditUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Usuário</DialogTitle>
          </DialogHeader>
          {editUser && (
            <UserForm
              user={editUser}
              isSelf={editUser.id === currentUser?.id}
              onSubmit={updateMutation.mutate}
              isLoading={updateMutation.isPending}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!resetUser} onOpenChange={(o) => !o && setResetUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Redefinir senha</DialogTitle>
            <DialogDescription>
              {resetUser?.name} será desconectado(a) e precisará entrar com a nova senha.
            </DialogDescription>
          </DialogHeader>
          <ResetPasswordForm onSubmit={resetMutation.mutate} isLoading={resetMutation.isPending} />
        </DialogContent>
      </Dialog>
    </div>
  )
}
