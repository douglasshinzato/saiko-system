import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/hooks/useAuth'
import { api, ApiError } from '@/lib/api'
import type { AuthResponse } from '@/types/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Informe a senha atual'),
    newPassword: z.string().min(6, 'Use ao menos 6 caracteres'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'As senhas não coincidem',
  })

type ChangePasswordFormData = z.infer<typeof changePasswordSchema>

const fields = [
  { name: 'currentPassword', label: 'Senha atual', autoComplete: 'current-password' },
  { name: 'newPassword', label: 'Nova senha', autoComplete: 'new-password' },
  { name: 'confirmPassword', label: 'Confirmar nova senha', autoComplete: 'new-password' },
] as const

function ChangePasswordForm({ onSuccess }: { onSuccess: () => void }) {
  const { login } = useAuth()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ChangePasswordFormData>({
    resolver: zodResolver(changePasswordSchema),
  })

  const mutation = useMutation({
    mutationFn: ({ currentPassword, newPassword }: ChangePasswordFormData) =>
      api.put<AuthResponse>('/auth/password', { currentPassword, newPassword }),
    onSuccess: ({ token }) => {
      login(token) // a troca invalida o token anterior
      toast.success('Senha alterada!')
      onSuccess()
    },
    onError: (e: ApiError) => toast.error(e.message),
  })

  return (
    <form
      id="change-password-form"
      onSubmit={handleSubmit((d) => mutation.mutate(d))}
      className="space-y-4"
    >
      {fields.map(({ name, label, autoComplete }) => (
        <div key={name} className="space-y-2">
          <Label htmlFor={`change-password-${name}`}>{label}</Label>
          <Input
            id={`change-password-${name}`}
            type="password"
            autoComplete={autoComplete}
            {...register(name)}
          />
          {errors[name] && <p className="text-sm text-destructive">{errors[name]?.message}</p>}
        </div>
      ))}
      <Button
        id="change-password-submit"
        type="submit"
        className="w-full"
        disabled={mutation.isPending}
      >
        {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Salvar
      </Button>
    </form>
  )
}

export function ChangePasswordDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Alterar senha</DialogTitle>
          <DialogDescription>
            Seus outros aparelhos conectados precisarão entrar de novo.
          </DialogDescription>
        </DialogHeader>
        <ChangePasswordForm onSuccess={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}
