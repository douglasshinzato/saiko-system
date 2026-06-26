import { z } from 'zod'

export const createUserSchema = z.object({
  name: z.string().min(1, 'Nome obrigatório'),
  username: z.string().min(3, 'Username deve ter ao menos 3 caracteres'),
  password: z.string().min(6, 'Senha deve ter ao menos 6 caracteres'),
  role: z.enum(['ADMIN', 'COLABORADOR']).default('COLABORADOR'),
})

export const updateUserSchema = createUserSchema
  .omit({ password: true })
  .partial()
  .extend({
    password: z.string().min(6).optional(),
  })

export const userParamsSchema = z.object({
  id: z.string().uuid(),
})

export type CreateUserInput = z.infer<typeof createUserSchema>
export type UpdateUserInput = z.infer<typeof updateUserSchema>
