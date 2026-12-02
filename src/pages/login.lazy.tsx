import type { QueryClient } from '@tanstack/react-query'
import { createLazyFileRoute, useRouter } from '@tanstack/react-router'
import { projectQueryOptions } from '@/entities/project'
import { SignInForm } from '@/features/sign-in'
import { t } from '@/shared/i18n'
import { lastMap } from '@/widgets/app-shell'

export const Route = createLazyFileRoute('/login')({
  component: LoginPage,
})

// Карта по умолчанию — «Как работать со stit-core» — живёт во встроенном проекте stit-core.
const GUIDE_PROJECT = 'stit-core'

// После входа — адрес возврата; без него — последняя открытая карта; её браузер не помнит — карта по умолчанию,
// а нет и её — «Проекты».
async function landing(target: string | undefined, queryClient: QueryClient): Promise<string> {
  if (target !== undefined) return target
  const last = lastMap()
  if (last) return `/projects/${last.project}/maps/${last.map}`
  const guide = await queryClient.fetchQuery(projectQueryOptions(GUIDE_PROJECT)).catch(() => null)
  const map = guide?.maps.find(({ isDefault }) => isDefault)
  return map ? `/projects/${GUIDE_PROJECT}/maps/${map.slug}` : '/'
}

function LoginPage() {
  const { redirect: target } = Route.useSearch()
  const { queryClient } = Route.useRouteContext()
  const { history } = useRouter()
  return (
    <div className="grid place-items-center min-h-full">
      <div className="flex flex-col gap-6 w-full max-w-menu-max p-6 rounded-sheet border border-subtle bg-sheet">
        <h1 className="m-0 text-title-lg">{t('app.vhod.title.title')}</h1>
        <SignInForm
          onSignedIn={() => void landing(target, queryClient).then((to) => history.push(to))}
        />
      </div>
    </div>
  )
}
