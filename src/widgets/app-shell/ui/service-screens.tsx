import { useQueryClient } from '@tanstack/react-query'
import { type ErrorComponentProps, Link, useMatches, useRouter } from '@tanstack/react-router'
import { sessionQueryKey } from '@/entities/session'
import { ApiError } from '@/shared/api'
import { t } from '@/shared/i18n'
import { Skeleton } from '@/shared/ui/skeleton'

const title = 'm-0 text-title-lg'
const text = 'mt-3 mb-6 text-secondary'

// Ждёт данных родитель, а слова — у открываемого экрана: заготовку объявляет последний маршрут адреса.
export function PendingScreen() {
  const loading = useMatches({ select: (matches) => matches.at(-1)?.staticData.loading })
  if (loading === undefined) return null
  return (
    <div className="flex flex-col gap-4">
      <h1 className={title}>{t(loading.title)}</h1>
      <Skeleton label={t(loading.status)} />
    </div>
  )
}

export function NotFoundScreen() {
  return (
    <>
      <h1 className={title}>{t('app.ne-najdeno.title.title')}</h1>
      <p className={text}>{t('app.ne-najdeno.body.body')}</p>
      <Link to="/" className="text-primary underline underline-offset-3">
        {t('app.ne-najdeno.to-projects.link')}
      </Link>
    </>
  )
}

export function ServiceErrorScreen({ error }: ErrorComponentProps) {
  const router = useRouter()
  const qc = useQueryClient()
  const signedOut = error instanceof ApiError && error.status === 401

  // Охрана помнит вход, а сеанс мог кончиться на сервере: без свежей сессии она не отведёт на вход.
  const reload = async () => {
    await qc.refetchQueries({ queryKey: sessionQueryKey })
    await router.invalidate()
  }

  return (
    <div role="alert">
      <h1 className={title}>
        {signedOut
          ? t('app.seans-zakonchilsya.title.title')
          : t('app.servis-ne-otvechaet.title.title')}
      </h1>
      <p className={text}>
        {signedOut ? t('app.seans-zakonchilsya.body.body') : t('app.servis-ne-otvechaet.body.body')}
      </p>
      <button
        type="button"
        onClick={() => void reload()}
        className="h-control px-4 rounded-control border border-strong text-primary cursor-pointer hover:bg-control-hover active:bg-control-active"
      >
        {signedOut
          ? t('app.seans-zakonchilsya.login.action')
          : t('app.servis-ne-otvechaet.retry.action')}
      </button>
    </div>
  )
}
