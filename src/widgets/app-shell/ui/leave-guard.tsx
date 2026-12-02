import { useQueryClient } from '@tanstack/react-query'
import { useBlocker, useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { type SaveStatus, useSaveStatus } from '@/entities/change'
import { t } from '@/shared/i18n'
import { ConfirmModal } from '@/shared/ui/modal'
import { keepEntry } from '../lib/keep-entry'

interface Place {
  routeId: string
  pathname: string
}

// Карта на экране — её холст и панель её элемента; ключ — проект и карта: переход внутри одной карты — не уход с неё.
const MAP = /^\/projects\/[^/]+\/maps\/[^/]+/

function canvasOf({ routeId, pathname }: Place) {
  return routeId.includes('/_canvas') ? (MAP.exec(pathname)?.[0] ?? null) : null
}

const isUnsaved = ({ kind }: SaveStatus) => kind === 'saving' || kind === 'failed'

// Уход с карты, пока правка пишется или не записана, переспрашивает: правка пропадёт. Ссылки, левая панель, шапка,
// «Назад» и «Вперёд» внутри кабинета — окном кабинета; закрытие вкладки, перезагрузку и чужой адрес спрашивает сам
// браузер.
export function LeaveGuard() {
  const router = useRouter()
  const client = useQueryClient()
  const status = useSaveStatus((state) => state.status)
  const onCanvas = () => {
    const leaf = router.state.matches.at(-1)
    return (
      leaf !== undefined && canvasOf({ ...leaf, pathname: router.state.location.pathname }) !== null
    )
  }
  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) => {
      const here = canvasOf(current)
      return here !== null && here !== canvasOf(next)
    },
    enableBeforeUnload: onCanvas,
    withResolver: true,
    // Блокировщик — только пока правка пишется или не записана: с ним каждый переход ждёт ответа, и адрес меняется
    // не сразу.
    disabled: !isUnsaved(status),
  })
  // Правка записалась, пока спрашивали, — терять нечего: уход продолжается сам.
  useEffect(() => {
    if (blocker.status === 'blocked' && !isUnsaved(status)) blocker.proceed?.()
  }, [blocker, status])
  const stay = () => {
    keepEntry(router.history.location.state.__TSR_index)
    blocker.reset?.()
  }
  const leave = () => {
    const left = blocker.current?.params
    // Незаписанная правка уходит вместе с картой: строке записи в шапке говорить больше не о чем.
    if (useSaveStatus.getState().status.kind === 'failed') {
      useSaveStatus.getState().setStatus({ kind: 'idle' })
    }
    // Из кеша она уходит тоже: вернувшись, видят записанное. Сброс — когда холст уже снят: при нём карта
    // загрузилась бы заново прямо на экране. Сущность карты — в куске холста, не в оболочке; он уже загружен.
    const off = router.subscribe('onResolved', () => {
      off()
      if (left === undefined || !('project' in left) || !('map' in left)) return
      void import('@/entities/xpm-map').then(({ xpmMapQueryKey }) => {
        client.removeQueries({ queryKey: xpmMapQueryKey(left.project, left.map) })
      })
    })
    blocker.proceed?.()
  }
  return (
    <ConfirmModal
      open={blocker.status === 'blocked'}
      title={t('app.shell.leave-unsaved.confirm-title')}
      confirm={t('app.shell.leave-unsaved-stay.action')}
      onConfirm={stay}
      cancel={t('app.shell.leave-unsaved-leave.action')}
      onCancel={leave}
      onClose={stay}
      focus="confirm"
    >
      <p>
        {t('app.shell.leave-unsaved.confirm-body', {
          state: status.kind === 'saving' ? 'writing' : 'failed',
        })}
      </p>
    </ConfirmModal>
  )
}
