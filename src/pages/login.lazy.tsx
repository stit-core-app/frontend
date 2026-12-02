import { createLazyFileRoute, useRouter } from '@tanstack/react-router'
import { SignInForm } from '@/features/sign-in'
import { t } from '@/shared/i18n'

export const Route = createLazyFileRoute('/login')({
  component: LoginPage,
})

function LoginPage() {
  const { redirect: target = '/' } = Route.useSearch()
  const { history } = useRouter()
  return (
    <div className="grid place-items-center min-h-full">
      <div className="flex flex-col gap-6 w-full max-w-menu-max p-6 rounded-sheet border border-subtle bg-sheet">
        <h1 className="m-0 text-title-lg">{t('app.vhod.title.title')}</h1>
        <SignInForm onSignedIn={() => history.push(target)} />
      </div>
    </div>
  )
}
