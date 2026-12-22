import { z } from 'zod'
import { passwordSchema } from './user.js'

export const loginSchema = z.object({
  username: z.string().min(1, 'Username obrigatório'),
  password: z.string().min(1, 'Senha obrigatória'),
})

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Senha atual obrigatória'),
  newPassword: passwordSchema,
})

export const jwtPayloadSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  role: z.enum(['ADMIN', 'COLABORADOR']),
})

export type LoginInput = z.infer<typeof loginSchema>
export type JwtPayload = z.infer<typeof jwtPayloadSchema>
