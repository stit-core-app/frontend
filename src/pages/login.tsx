import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { z } from 'zod'
import { sessionQueryOptions } from '@/entities/session'
import { SignInForm } from '@/features/sign-in'

// Куда вернуть после входа — только адрес самого кабинета: «//хост» и «/\хост» браузер считает чужим сайтом.
const LoginSearch = z.object({
  redirect: z
    .string()
    .regex(/^\/(?![/\\])/)
    .optional()
    .catch(undefined),
})

export const Route = createFileRoute('/login')({
  validateSearch: LoginSearch,
  beforeLoad: async ({ context }) => {
    const session = await context.queryClient.ensureQueryData(sessionQueryOptions)
    if (session) throw redirect({ to: '/profile' })
  },
  component: LoginPage,
})

function LoginPage() {
  const { redirect: target = '/' } = Route.useSearch()
  const { history } = useRouter()
  return (
    <div className="grid place-items-center min-h-full">
      <div className="flex flex-col gap-6 w-full max-w-menu-max p-6 rounded-sheet border border-subtle bg-sheet">
        <h1 className="m-0 text-title-lg">Вход</h1>
        <SignInForm onSignedIn={() => history.push(target)} />
      </div>
    </div>
  )
}
