import { z } from 'zod'

// Форма ловит опечатку, а не судит почту: бэкенд принимает и домен без точки, и кириллицу — z.email() их отвергает.
const EMAIL = /^[^\s@]+@[^\s@]+$/

export const SignInSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, { message: 'Введите почту', abort: true })
    .regex(EMAIL, { message: 'Введите почту полностью, например name@example.com' }),
  password: z.string().min(1, { message: 'Введите пароль' }),
})

export type SignInInput = z.infer<typeof SignInSchema>
