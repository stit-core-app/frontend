import { hashKey, type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ApiError, apiClient } from '@/shared/api'
import { useSaveStatus } from '../model/save-status'
import {
  type ChangeDraft,
  type ChangeFailure,
  type ChangeResult,
  ChangeResultSchema,
  COLLISION,
  type Decision,
  type DecisionResult,
  DecisionResultSchema,
  failureOf,
} from '../model/schema'

// Что видел кабинет: версия документа и отметка последней загрузки из файлов (загрузки не было — null). Другая
// отметка у сервера — вид устарел, правку он не примет.
export interface Seen {
  version: number
  load: string | null
}

// Правка уходит с тем, что видел кабинет, и ключом запроса: повтор с тем же ключом сервер второй раз не вносит.
export async function recordChange(
  path: string,
  draft: ChangeDraft,
  seen: Seen,
  requestId: string,
): Promise<ChangeResult> {
  const body = {
    ...draft,
    expected_version: seen.version,
    seen_load: seen.load,
    request_id: requestId,
  }
  return ChangeResultSchema.parse(await apiClient.post(`${path}/changes`, { body })).data
}

// Разбор столкновения уходит с отметкой загрузки, которую видел кабинет, и ключом запроса: повтор с тем же ключом
// отдаёт записанный разбор.
export async function decideChange(
  path: string,
  n: number,
  decision: Decision,
  load: string | null,
  requestId: string,
): Promise<DecisionResult> {
  const body = { decision, seen_load: load, request_id: requestId }
  const response = await apiClient.post(`${path}/changes/${n}/decision`, { body })
  return DecisionResultSchema.parse(response).data
}

// Документ, который правят: его ключ в кеше, адрес у API, что видел кабинет, как правка ложится на документ до ответа
// и тот ли в свежем документе элемент, который правят.
export interface ChangeTarget<Data> {
  queryKey: QueryKey
  path: () => Promise<string>
  seenOf: (data: Data) => Seen
  withVersion: (data: Data, version: number) => Data
  apply: (data: Data, draft: ChangeDraft) => Data
  sameTarget: (before: Data, now: Data, draft: ChangeDraft) => boolean
}

interface Attempt {
  draft: ChangeDraft
  requestId: string
  // Повтор: правка уже лежит в кеше.
  again: boolean
  // Повтор, который кабинет сделал сам после обновления карты: второй раз он его не делает.
  auto: boolean
}

// Разбор столкновения n: что выбрал человек и ключ запроса.
interface Choice {
  n: number
  choice: Decision
  requestId: string
}

// Незаписанная правка и документ сервера под ней: к нему возвращает «Отменить правку».
interface Unwritten<Data> {
  attempt: Attempt
  before: Data | undefined
}

// Последняя правка не записана: почему, причина словами от сервера, что за действие и чей это элемент — у него
// кабинет показывает причину и действия.
export interface ChangeFailed {
  reason: ChangeFailure
  detail: string | undefined
  action: ChangeDraft['action']
  ref: string
}

// Карту изменили, перезагрузили из файлов или id нового элемента заняли, пока правка шла: кабинет сам обновляет
// карту и повторяет правку один раз, если элемент правки за это время не меняли.
const REFRESHED: ReadonlySet<ChangeFailure> = new Set(['stale', 'reloaded', 'id-taken'])
// После остальных отказов карта под правкой — та, что у сервера сейчас: устойчивая, только для чтения, с правкой
// агента. Не берут её, когда без связи её не получить и когда того, к чему правка относится, на ней нет.
const KEEP_VIEW: ReadonlySet<ChangeFailure> = new Set(['failed', 'reference', 'missing'])

// Запись правок документа: правка сразу видна в кеше, правки уходят по одной и по очереди — следующая несёт версию
// после предыдущей. Незаписанная правка с карты не уходит: документ, пришедший с сервера заново, получает её поверх
// себя, пока её не повторят или не отменят. Пока она не записана, новых правок кабинет не начинает.
export function useRecordChange<Data>({
  queryKey,
  path,
  seenOf,
  withVersion,
  apply,
  sameTarget,
}: ChangeTarget<Data>) {
  const client = useQueryClient()
  const setStatus = useSaveStatus((state) => state.setStatus)
  // Ссылка, а не состояние: документ с сервера получает правку поверх себя сразу, в том же обработчике кеша.
  const kept = useRef<Unwritten<Data> | null>(null)
  const [unwritten, setUnwritten] = useState(false)
  const [failed, setFailed] = useState<ChangeFailed | null>(null)
  // Номер последней своей записанной правки — и ответа на правку тоже: её отменяет отмена. После отмены отменять нечего
  // — отмена отмены вернула бы отменённое.
  const [last, setLast] = useState<number | null>(null)
  const [collided, setCollided] = useState<ChangeResult | null>(null)
  const hash = hashKey(queryKey)
  // Очередь записи документа: правки и разборы уходят по одному, в порядке нажатий.
  const scope = { id: JSON.stringify(queryKey) }

  const keep = (next: Unwritten<Data> | null) => {
    kept.current = next
    setUnwritten(next !== null)
  }

  // Документ пришёл с сервера заново: он — карта под правкой, правка — снова поверх него.
  const reapply = useEffectEvent(() => {
    const now = kept.current
    const data = client.getQueryData<Data>(queryKey)
    if (!now || data === undefined) return
    now.before = data
    client.setQueryData<Data>(queryKey, apply(data, now.attempt.draft))
  })

  useEffect(
    () =>
      client.getQueryCache().subscribe((event) => {
        if (event.type !== 'updated' || event.query.queryHash !== hash) return
        // Ручная запись — своя: правка в ней уже есть.
        if (event.action.type === 'success' && !event.action.manual) reapply()
      }),
    [client, hash],
  )

  const refresh = () => client.refetchQueries({ queryKey, type: 'all' })

  const fail = (reason: ChangeFailure, error: unknown, { draft }: Attempt) => {
    setStatus({ kind: 'failed', failure: reason })
    const detail = error instanceof ApiError ? error.detail : undefined
    setFailed({ reason, detail, action: draft.action, ref: draft.target.ref })
  }

  const mutation = useMutation({
    scope,
    mutationFn: async ({ draft, requestId }: Attempt) => {
      const data = client.getQueryData<Data>(queryKey)
      if (data === undefined) throw new Error('Документа правки нет в кеше')
      return recordChange(await path(), draft, seenOf(data), requestId)
    },
    onMutate: async ({ draft, again }) => {
      await client.cancelQueries({ queryKey })
      const before = client.getQueryData<Data>(queryKey)
      // Что вернёт отмена, знает сервер: до ответа её на карте нет.
      if (before !== undefined && !again && draft.action !== 'undo') {
        client.setQueryData<Data>(queryKey, apply(before, draft))
      }
      // Строка записи до правки: отмена, которой нечего отменять, возвращает её.
      const shown = useSaveStatus.getState().status
      setStatus({ kind: 'saving' })
      setFailed(null)
      setCollided(null)
      return { before, shown }
    },
    onSuccess: (result, attempt, context) => {
      const { draft } = attempt
      // Столкновение легло в журнал, а не на карту: под правкой остаётся карта сервера с её версией — в ней нет поздних
      // правок, с которыми правка столкнулась.
      const collision = result.state === COLLISION
      const before = attempt.again && kept.current ? kept.current.before : context.before
      keep(null)
      setCollided(collision ? result : null)
      setLast(draft.action === 'undo' || collision ? null : result.n)
      if (!collision) {
        client.setQueryData<Data>(queryKey, (data) =>
          data === undefined ? data : withVersion(data, result.version),
        )
      } else if (before !== undefined) {
        client.setQueryData<Data>(queryKey, before)
      }
      setStatus({ kind: 'written', at: new Date() })
      void client.invalidateQueries({ queryKey, refetchType: 'all' })
    },
    onError: (error, attempt, context) => {
      const reason = failureOf(error)
      // Правка ничего не меняет — записывать нечего: она закрывается как записанная.
      if (reason === 'nothing') {
        keep(null)
        setStatus({ kind: 'written', at: new Date() })
        void client.invalidateQueries({ queryKey, refetchType: 'all' })
        return
      }
      // Отмену на карте не держат: её там и нет, и после отказа теряться нечему — в шапке то, что было до отмены.
      if (attempt.draft.action === 'undo') {
        fail(reason, error, attempt)
        if (context) setStatus(context.shown)
        if (!KEEP_VIEW.has(reason)) void refresh()
        return
      }
      const before = attempt.again && kept.current ? kept.current.before : context?.before
      keep({ attempt, before })
      if (REFRESHED.has(reason) && !attempt.auto && before !== undefined) {
        void again(attempt, before, () => fail(reason, error, attempt))
        return
      }
      fail(reason, error, attempt)
      if (!KEEP_VIEW.has(reason)) void refresh()
    },
  })

  // Разбор — в той же очереди, что правки документа: правка, ушедшая раньше, записывается первой. Карта после разбора
  // приходит с сервера заново: подтверждение меняет её там, а не в кеше.
  const decision = useMutation({
    scope,
    mutationFn: async ({ n, choice, requestId }: Choice) => {
      const data = client.getQueryData<Data>(queryKey)
      if (data === undefined) throw new Error('Документа правки нет в кеше')
      return decideChange(await path(), n, choice, seenOf(data).load, requestId)
    },
    onMutate: () => {
      setStatus({ kind: 'saving' })
      setFailed(null)
    },
    onSuccess: (result) => {
      // Ответ — своя последняя правка: отмена возвращает правку к ответу.
      setLast(result.n)
      setCollided((now) => (now?.n === result.decided.n ? null : now))
      setStatus({ kind: 'written', at: new Date() })
      void client.invalidateQueries({ queryKey, refetchType: 'all' })
    },
    onError: (error) => {
      const reason = failureOf(error)
      setStatus({ kind: 'failed', failure: reason })
      if (!KEEP_VIEW.has(reason)) void refresh()
    },
  })

  const send = async (attempt: Attempt): Promise<ChangeResult | null> => {
    try {
      return await mutation.mutateAsync(attempt)
    } catch {
      return null
    }
  }

  // Повтор на свежей карте — с её версией и отметкой загрузки и с тем же ключом: отказ сервер не записал.
  const again = async (attempt: Attempt, before: Data, otherwise: () => void) => {
    await refresh()
    const now = kept.current?.before
    if (now !== undefined && sameTarget(before, now, attempt.draft)) {
      await send({ ...attempt, again: true, auto: true })
      return
    }
    otherwise()
  }

  return {
    // Итог правки или null, если она не записана: что пошло не так, говорит failed.
    record: (draft: ChangeDraft) =>
      kept.current
        ? Promise.resolve(null)
        : send({ draft, requestId: crypto.randomUUID(), again: false, auto: false }),
    failed,
    last,
    // Последняя правка легла столкновением: номер и элементы с местами на карте — выбор встаёт по ним, не дожидаясь
    // карты заново.
    collided,
    // Правка не записана и лежит на карте.
    unwritten,
    retry: () =>
      kept.current
        ? send({ ...kept.current.attempt, again: true, auto: false })
        : Promise.resolve(null),
    // Отмена своей последней записанной правки — действием над документом целиком. Отменили, отменять нечего или
    // отмена ничего не меняет — null, отказ — его причина: кабинет говорит её уведомлением.
    undo: async (target: ChangeDraft['target']): Promise<ChangeFailure | null> => {
      if (last === null || kept.current) return null
      const draft: ChangeDraft = { action: 'undo', target, value: last }
      try {
        await mutation.mutateAsync({
          draft,
          requestId: crypto.randomUUID(),
          again: false,
          auto: false,
        })
        return null
      } catch (error) {
        const failure = failureOf(error)
        return failure === 'nothing' ? null : failure
      }
    },
    // Ответ на неразобранную правку n: у столкновения confirm — взять пришедшее, reject — оставить действующее; у
    // допущения агента — подтвердить или отклонить. Ответили — null, отказ — его причина: кабинет говорит её у выбора.
    decide: (n: number, choice: Decision): Promise<ChangeFailure | null> =>
      decision
        .mutateAsync({ n, choice, requestId: crypto.randomUUID() })
        .then(() => null, failureOf),
    // Карта заново с сервера; незаписанная правка остаётся поверх неё.
    refresh: async () => {
      await refresh()
    },
    discard: () => {
      const before = kept.current?.before
      if (before !== undefined) client.setQueryData<Data>(queryKey, before)
      keep(null)
      setFailed(null)
      setStatus({ kind: 'idle' })
    },
  }
}
