import { useQueryClient } from '@tanstack/react-query'
import { type ErrorComponentProps, useMatches, useRouter } from '@tanstack/react-router'
import { sessionQueryKey } from '@/entities/session'
import { ApiError } from '@/shared/api'
import { t } from '@/shared/i18n'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { TextLink } from '@/shared/ui/link'
import { Skeleton } from '@/shared/ui/skeleton'

const title = 'm-0 text-title-lg'
const text = 'mt-3 mb-6 text-secondary'

// Ждёт данных родитель, а слова — у открываемого экрана: заготовку объявляет последний маршрут адреса.
export function PendingScreen() {
  const loading = useMatches({ select: (matches) => matches.at(-1)?.staticData.loading })
  if (loading === undefined) return null
  return (
    <div className="flex flex-col gap-4">
      <h1 data-placeholder="" className={title}>
        {t(loading.title)}
      </h1>
      <Skeleton label={t(loading.status)} />
    </div>
  )
}

export function NotFoundScreen() {
  return (
    <>
      <h1 className={title}>{t('app.ne-najdeno.title.title')}</h1>
      <p className={text}>{t('app.ne-najdeno.body.body')}</p>
      <TextLink to="/">{t('app.ne-najdeno.to-projects.link')}</TextLink>
    </>
  )
}

// Причина словами — первая фраза ответа сервера, со строчной и без точки: она встаёт в середину сообщения. Сервер
// причины не назвал — «сервис ответил ошибкой».
function reasonOf(error: Error): string {
  const [first = ''] = (error instanceof ApiError ? (error.detail ?? '') : '')
    .trim()
    .split(/(?<=\.)\s/)
  const text = first.replace(/\.$/, '')
  if (text === '') return t('app.shell.reason-server-error.label')
  return text.charAt(0).toLowerCase() + text.slice(1)
}

// Данные экрана не пришли: заголовок экрана и сообщение у места — что не открылось, причина и «Повторить». Связи нет
// или сеанс кончился — экран кабинета целиком: у них свои слова и свой выход. Так же — у экрана без своего сообщения.
export function LoadErrorScreen(props: ErrorComponentProps) {
  const router = useRouter()
  const screen = useMatches({ select: (matches) => matches.at(-1)?.staticData.loading })
  const { error } = props
  const expired = error instanceof ApiError && error.status === 401
  if (screen?.failed === undefined || expired || error instanceof TypeError) {
    return <ServiceErrorScreen {...props} />
  }
  return (
    <div className="flex flex-col gap-4 max-w-text-max">
      <h1 className={title}>{t(screen.title)}</h1>
      <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
        <p>{t(screen.failed.message, { reason: reasonOf(error) })}</p>
        <div className="mt-3">
          <Button onClick={() => void router.invalidate()}>{t(screen.failed.retry)}</Button>
        </div>
      </Alert>
    </div>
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
      <Button variant="primary" onClick={() => void reload()}>
        {signedOut
          ? t('app.seans-zakonchilsya.login.action')
          : t('app.servis-ne-otvechaet.retry.action')}
      </Button>
    </div>
  )
}
