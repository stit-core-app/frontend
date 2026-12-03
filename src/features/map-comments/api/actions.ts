import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { useSaveStatus } from '@/entities/change'
import {
  commentApi,
  commentFailureOf,
  commentsPath,
  type MapComments,
  mapCommentsQueryKey,
  type NewThread,
  type Thread,
  withoutThread,
  withThread,
} from '@/entities/comment'
import { type XpmMapResponse, xpmMapQueryKey } from '@/entities/xpm-map'
import { t } from '@/shared/i18n'
import { closeToast, showToast } from '@/shared/ui/toast'
import { useCommentsUi } from '../model/store'

type Call<T> = (path: string, seen: string | null) => Promise<T>

// Запись веток одной карты. home — адрес элемента, у которого пишут: там встанет сообщение, если запись не пройдёт.
export function commentActions(client: QueryClient, project: string, map: string, home: string) {
  const key = mapCommentsQueryKey(project, map)
  const where = `${project}/${map}`
  const seen = () =>
    client.getQueryData<XpmMapResponse>(xpmMapQueryKey(project, map))?.folder.loaded?.at ?? null

  // Карту загрузили из файлов, пока её смотрели: кабинет берёт её заново и повторяет запись один раз.
  const send = async <T>(call: Call<T>): Promise<T> => {
    const path = await commentsPath(client, project, map)
    try {
      return await call(path, seen())
    } catch (error) {
      if (commentFailureOf(error) !== 'reloaded') throw error
      await client.refetchQueries({ queryKey: xpmMapQueryKey(project, map), type: 'all' })
      return call(path, seen())
    }
  }
  const sync = () => void client.invalidateQueries({ queryKey: key })
  const put = (thread: Thread) => {
    client.setQueryData<MapComments>(key, (list) => list && withThread(list, thread))
    sync()
  }

  // Записано — true. Ветки уже нет или она уже в этом состоянии — список заново, без сообщения. Удалённую не вернуть —
  // сообщение в комментариях элемента: уведомление ушло бы само. Иначе над полем комментария — сообщение с
  // «Повторить»: повтор идёт с тем же ключом запроса, введённое остаётся в поле.
  const attempt = async (run: () => Promise<void>): Promise<boolean> => {
    try {
      await run()
      const { failed, lost } = useCommentsUi.getState()
      if (failed?.where === where) useCommentsUi.setState({ failed: null })
      if (lost?.where === where && lost.home === home) useCommentsUi.setState({ lost: null })
      return true
    } catch (error) {
      const failure = commentFailureOf(error)
      if (failure === 'gone' || failure === 'same') {
        sync()
        return true
      }
      if (failure === 'restore-unavailable') {
        useCommentsUi.setState({ lost: { where, home } })
        sync()
        return false
      }
      useCommentsUi.setState({ failed: { where, home, retry: () => attempt(run) } })
      return false
    }
  }

  // Возврат удалённой ветки: уведомление об удалении уходит сразу, второй Ctrl+Z уже отменяет правку карты.
  const restore = (id: number) => {
    const { removed } = useCommentsUi.getState()
    if (removed?.where === where && removed.id === id) {
      closeToast(removed.toast)
      useCommentsUi.setState({ removed: null })
    }
    return attempt(async () => put(await send((path, load) => commentApi.restore(path, id, load))))
  }

  return {
    post: (draft: NewThread) => {
      const requestId = crypto.randomUUID()
      return attempt(async () =>
        put(await send((path, load) => commentApi.post(path, draft, load, requestId))),
      )
    },
    reply: (id: number, text: string) => {
      const requestId = crypto.randomUUID()
      return attempt(async () =>
        put(await send((path, load) => commentApi.reply(path, id, text, load, requestId))),
      )
    },
    state: (id: number, state: Thread['state']) =>
      attempt(async () => put(await send((path, load) => commentApi.state(path, id, state, load)))),
    // Удаление без окна: вернуть ветку — «Отменить» в уведомлении или Ctrl+Z.
    remove: (id: number) =>
      attempt(async () => {
        await send((path, load) => commentApi.remove(path, id, load))
        client.setQueryData<MapComments>(key, (list) => list && withoutThread(list, id))
        sync()
        const toast = showToast(t('karta.element.comment-removed.toast'), {
          label: t('karta.element.comment-removed-undo.action'),
          run: () => void restore(id),
        })
        useCommentsUi.setState({ removed: { where, home, id, toast, at: Date.now() } })
      }),
    restore,
  }
}

export function useCommentActions(project: string, map: string, home: string) {
  return commentActions(useQueryClient(), project, map, home)
}

// Ctrl+Z после удаления ветки возвращает её, если после удаления не записали правку карты: правку, записанную позже,
// отменяет сама отмена правки. Вернули — true.
export function restoreRemoved(client: QueryClient, project: string, map: string): boolean {
  const { removed } = useCommentsUi.getState()
  if (removed?.where !== `${project}/${map}`) return false
  const status = useSaveStatus.getState().status
  if (status.kind === 'written' && status.at.getTime() > removed.at) return false
  void commentActions(client, project, map, removed.home).restore(removed.id)
  return true
}
