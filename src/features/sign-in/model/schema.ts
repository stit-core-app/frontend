import { z } from 'zod'

export const SignInSchema = z.object({
  login: z.string().trim().min(1, { message: 'Введите логин' }),
  password: z.string().min(1, { message: 'Введите пароль' }),
})

export type SignInInput = z.infer<typeof SignInSchema>
