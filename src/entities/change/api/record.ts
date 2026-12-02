import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { apiClient } from '@/shared/api'
import { useSaveStatus } from '../model/save-status'
import {
  type ChangeDraft,
  type ChangeFailure,
  type ChangeResult,
  ChangeResultSchema,
  failureOf,
} from '../model/schema'

// Правка уходит с версией, которую видел кабинет, и ключом запроса: повтор с тем же ключом сервер второй раз не
// вносит.
export async function recordChange(
  path: string,
  draft: ChangeDraft,
  version: number,
  requestId: string,
): Promise<ChangeResult> {
  const body = { ...draft, expected_version: version, request_id: requestId }
  return ChangeResultSchema.parse(await apiClient.post(`${path}/changes`, { body })).data
}

// Документ, который правят: его ключ в кеше, адрес у API, версия и как правка ложится на него до ответа.
export interface ChangeTarget<Data> {
  queryKey: QueryKey
  path: () => Promise<string>
  versionOf: (data: Data) => number
  withVersion: (data: Data, version: number) => Data
  apply: (data: Data, draft: ChangeDraft) => Data
}

interface Attempt {
  draft: ChangeDraft
  requestId: string
  // Повтор: правка уже лежит на карте.
  again: boolean
}

interface Unwritten<Data> {
  attempt: Attempt
  before: Data | undefined
}

// Последняя правка не записана: почему и чей это элемент — у него кабинет показывает причину и действия.
export interface ChangeFailed {
  reason: ChangeFailure
  ref: string
}

// Запись правок документа: правка сразу видна в кеше, правки уходят по одной и по очереди — следующая несёт версию
// после предыдущей. Отказ сервера убирает правку с карты; сбой без ответа оставляет её до «Повторить» или
// «Отменить правку».
export function useRecordChange<Data>({
  queryKey,
  path,
  versionOf,
  withVersion,
  apply,
}: ChangeTarget<Data>) {
  const client = useQueryClient()
  const setStatus = useSaveStatus((state) => state.setStatus)
  const [unwritten, setUnwritten] = useState<Unwritten<Data> | null>(null)
  const [failed, setFailed] = useState<ChangeFailed | null>(null)

  const mutation = useMutation({
    scope: { id: JSON.stringify(queryKey) },
    mutationFn: async ({ draft, requestId }: Attempt) => {
      const data = client.getQueryData<Data>(queryKey)
      if (data === undefined) throw new Error('Документа правки нет в кеше')
      return recordChange(await path(), draft, versionOf(data), requestId)
    },
    onMutate: async ({ draft, again }) => {
      await client.cancelQueries({ queryKey })
      const before = client.getQueryData<Data>(queryKey)
      if (before !== undefined && !again) client.setQueryData<Data>(queryKey, apply(before, draft))
      setStatus({ kind: 'saving' })
      setFailed(null)
      return { before }
    },
    onSuccess: (result) => {
      client.setQueryData<Data>(queryKey, (data) =>
        data === undefined ? data : withVersion(data, result.version),
      )
      setUnwritten(null)
      setStatus({ kind: 'written', at: new Date() })
      void client.invalidateQueries({ queryKey, refetchType: 'all' })
    },
    onError: (error, attempt, context) => {
      const reason = failureOf(error)
      setStatus({ kind: 'failed', failure: reason })
      setFailed({ reason, ref: attempt.draft.target.ref })
      if (reason === 'failed') {
        setUnwritten((last) =>
          attempt.again && last ? last : { attempt, before: context?.before },
        )
        return
      }
      setUnwritten(null)
      if (context?.before !== undefined) client.setQueryData<Data>(queryKey, context.before)
      void client.invalidateQueries({ queryKey, refetchType: 'all' })
    },
  })

  const send = async (attempt: Attempt): Promise<ChangeResult | null> => {
    try {
      return await mutation.mutateAsync(attempt)
    } catch {
      return null
    }
  }

  return {
    // Итог правки или null, если она не записана: что пошло не так, говорит failed.
    record: (draft: ChangeDraft) => send({ draft, requestId: crypto.randomUUID(), again: false }),
    failed,
    // Правка не записана без ответа сервера и ещё лежит на карте.
    unwritten: unwritten !== null,
    retry: () => (unwritten ? send({ ...unwritten.attempt, again: true }) : Promise.resolve(null)),
    discard: () => {
      if (unwritten?.before !== undefined) client.setQueryData<Data>(queryKey, unwritten.before)
      setUnwritten(null)
      setFailed(null)
      setStatus({ kind: 'idle' })
    },
  }
}
