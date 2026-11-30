import { useQueryClient } from '@tanstack/react-query'
import { type ErrorComponentProps, Link, useRouter } from '@tanstack/react-router'
import { sessionQueryKey } from '@/entities/session'
import { ApiError } from '@/shared/api'

const title = 'm-0 text-title-lg'
const text = 'mt-3 mb-6 text-secondary'

export function NotFoundScreen() {
  return (
    <>
      <h1 className={title}>Страница не найдена</h1>
      <p className={text}>Возможно, в адресе опечатка или страницы больше нет</p>
      <Link to="/" className="text-primary underline underline-offset-3">
        К проектам заказчиков
      </Link>
    </>
  )
}

const SERVICE_DOWN = {
  heading: 'Сервис кабинета не отвечает',
  advice: 'Проверьте, что он запущен, или попросите агента запустить его',
  action: 'Повторить',
}

const SIGNED_OUT = {
  heading: 'Сеанс закончился',
  advice: 'Войдите заново — откроется этот же экран',
  action: 'Войти',
}

export function ServiceErrorScreen({ error }: ErrorComponentProps) {
  const router = useRouter()
  const qc = useQueryClient()
  const { heading, advice, action } =
    error instanceof ApiError && error.status === 401 ? SIGNED_OUT : SERVICE_DOWN

  // Охрана помнит вход, а сеанс мог кончиться на сервере: без свежей сессии она не отведёт на вход.
  const reload = async () => {
    await qc.refetchQueries({ queryKey: sessionQueryKey })
    await router.invalidate()
  }

  return (
    <div role="alert">
      <h1 className={title}>{heading}</h1>
      <p className={text}>{advice}</p>
      <button
        type="button"
        onClick={() => void reload()}
        className="h-control px-4 rounded-control border border-strong text-primary cursor-pointer hover:bg-control-hover active:bg-control-active"
      >
        {action}
      </button>
    </div>
  )
}
