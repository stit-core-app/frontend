import { z } from 'zod'
import { t } from '@/shared/i18n'

// Форма ловит опечатку, а не судит почту: бэкенд принимает и домен без точки, и кириллицу — z.email() их отвергает.
const EMAIL = /^[^\s@]+@[^\s@]+$/

// Тексты ошибок — функцией: схему собирают при загрузке модуля, а каталог текстов приходит позже.
export const SignInSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, { error: () => t('app.vhod.email-empty.error'), abort: true })
    .regex(EMAIL, { error: () => t('app.vhod.email-format.error') }),
  password: z.string().min(1, { error: () => t('app.vhod.password-empty.error') }),
})

export type SignInInput = z.infer<typeof SignInSchema>
