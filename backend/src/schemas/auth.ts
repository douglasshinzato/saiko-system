import { z } from 'zod'

export const loginSchema = z.object({
  username: z.string().min(1, 'Username obrigatório'),
  password: z.string().min(1, 'Senha obrigatória'),
})

export const jwtPayloadSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  role: z.enum(['ADMIN', 'COLABORADOR']),
})

export type LoginInput = z.infer<typeof loginSchema>
export type JwtPayload = z.infer<typeof jwtPayloadSchema>
