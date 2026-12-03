import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod/mini'
import { sessionQueryOptions } from '@/entities/session'

// Куда вернуть после входа — только адрес самого кабинета: «//хост» и «/\хост» браузер считает чужим сайтом.
const LoginSearch = z.object({
  redirect: z.catch(z.optional(z.string().check(z.regex(/^\/(?![/\\])/))), undefined),
})

// Форма входа — в login.lazy.tsx: вошедшему она не нужна, и в начальную загрузку не входит.
export const Route = createFileRoute('/login')({
  validateSearch: LoginSearch,
  beforeLoad: async ({ context }) => {
    const session = await context.queryClient.ensureQueryData(sessionQueryOptions)
    if (session) throw redirect({ to: '/' })
  },
})
