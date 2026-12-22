import { z } from 'zod'

export const passwordSchema = z.string().min(6, 'Senha deve ter ao menos 6 caracteres')

const roleSchema = z.enum(['ADMIN', 'COLABORADOR'])

export const createUserSchema = z.object({
  name: z.string().trim().min(1, 'Nome obrigatório'),
  username: z.string().trim().min(3, 'Username deve ter ao menos 3 caracteres'),
  password: passwordSchema,
  role: roleSchema.default('COLABORADOR'),
})

// O papel é redefinido sem o default: com ele, editar sem enviar `role` rebaixaria um ADMIN
export const updateUserSchema = createUserSchema.extend({ role: roleSchema }).partial()

export const userParamsSchema = z.object({
  id: z.string().uuid(),
})

export type CreateUserInput = z.infer<typeof createUserSchema>
export type UpdateUserInput = z.infer<typeof updateUserSchema>
