import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import {
  createTestQueryClient,
  HttpResponse,
  http,
  server,
  setupMockApi,
} from '@/shared/lib/testing'
import { useSaveStatus } from '../model/save-status'
import { recordChange, useRecordChange } from './record'

setupMockApi('authenticated')

// Документ правки в тесте — список слов с версией; правка добавляет слово.
interface Doc {
  version: number
  words: string[]
}

const KEY = ['doc', 1] as const
const DRAFT = { action: 'add', target: { ref: 'doc:word:1' }, value: 'три' } as const

interface Sent {
  expected_version: number
  request_id: string
  action: string
}

function setup(respond: (sent: Sent, count: number) => Response | Promise<Response>) {
  const sent: Sent[] = []
  let served: Doc = { version: 1, words: ['раз', 'два'] }
  server.use(
    http.get('/api/docs/1', () => HttpResponse.json(served)),
    http.post('/api/docs/1/changes', async ({ request }) => {
      const body = (await request.json()) as Sent
      sent.push(body)
      const response = await respond(body, sent.length)
      if (response.ok)
        served = { version: body.expected_version + 1, words: [...served.words, 'три'] }
      return response
    }),
  )
  const client = createTestQueryClient()
  client.setQueryData<Doc>(KEY, { version: 1, words: ['раз', 'два'] })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(
    () =>
      useRecordChange<Doc>({
        queryKey: KEY,
        path: () => Promise.resolve('/docs/1'),
        versionOf: (doc) => doc.version,
        withVersion: (doc, version) => ({ ...doc, version }),
        apply: (doc, draft) => ({ ...doc, words: [...doc.words, String(draft.value)] }),
      }),
    { wrapper },
  )
  // Документ из кеша; его спрашивают заново после записи — ответ сервера тот, что он внёс.
  client.setQueryDefaults(KEY, {
    queryFn: async () => (await fetch('/api/docs/1')).json() as Promise<Doc>,
  })
  return { sent, client, result, doc: () => client.getQueryData<Doc>(KEY) }
}

const written = (sent: Sent) =>
  HttpResponse.json({
    data: {
      n: sent.expected_version + 1,
      version: sent.expected_version + 1,
      state: null,
      items: [],
    },
  })

const status = () => useSaveStatus.getState().status

afterEach(() => act(() => useSaveStatus.getState().setStatus({ kind: 'idle' })))

describe('запись правки', () => {
  it('правка уходит с версией, которую видел кабинет, и ключом запроса; ответ — номер и новая версия', async () => {
    const { sent, result, doc } = setup(written)

    let outcome: unknown
    await act(async () => {
      outcome = await result.current.record(DRAFT)
    })

    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ ...DRAFT, expected_version: 1 })
    expect(sent[0]?.request_id).toMatch(/^[\da-f-]{36}$/)
    expect(outcome).toEqual({ n: 2, version: 2, state: null, items: [] })
    expect(status()).toMatchObject({ kind: 'written' })
    await waitFor(() => expect(doc()).toEqual({ version: 2, words: ['раз', 'два', 'три'] }))
  })

  it('правка на месте сразу, до ответа; пока ответа нет — «записывается»', async () => {
    let answer: (value: Response) => void = () => undefined
    const { result, doc } = setup(() => new Promise<Response>((resolve) => (answer = resolve)))

    let pending: Promise<unknown> = Promise.resolve()
    act(() => {
      pending = result.current.record(DRAFT)
    })

    await waitFor(() => expect(doc()?.words).toEqual(['раз', 'два', 'три']))
    expect(status()).toEqual({ kind: 'saving' })
    await act(async () => {
      answer(HttpResponse.json({ data: { n: 2, version: 2, state: null, items: [] } }))
      await pending
    })
    expect(status()).toMatchObject({ kind: 'written' })
  })

  it('правки подряд уходят по очереди: следующая несёт версию после предыдущей', async () => {
    const { sent, result } = setup(written)

    await act(async () => {
      await Promise.all([result.current.record(DRAFT), result.current.record(DRAFT)])
    })

    expect(sent.map(({ expected_version: version }) => version)).toEqual([1, 2])
  })
})

describe('правка не записана', () => {
  it.each([
    ['устаревший вид', 409, 'STALE_VERSION', 'stale'],
    ['место держит правка агента', 409, 'ELEMENT_LOCKED', 'locked'],
    ['файлы изменили в обход', 409, 'FILES_CHANGED', 'files'],
    ['карта была бы неверной', 422, 'REFERENCE_BROKEN', 'refused'],
  ])('%s — правка уходит с карты, карта приходит заново', async (_, code, reason, failure) => {
    const { result, doc } = setup(() =>
      HttpResponse.json({ status: code, code: reason }, { status: code }),
    )

    let outcome: unknown = 'нет'
    await act(async () => {
      outcome = await result.current.record(DRAFT)
    })

    expect(outcome).toBeNull()
    expect(result.current.failed).toEqual({ reason: failure, ref: 'doc:word:1' })
    expect(result.current.unwritten).toBe(false)
    expect(status()).toEqual({ kind: 'failed', failure })
    expect(doc()).toEqual({ version: 1, words: ['раз', 'два'] })
  })

  it('сбой без ответа — правка остаётся на карте; «Повторить» шлёт её с тем же ключом и записывает', async () => {
    const { sent, result, doc } = setup((body, count) =>
      count === 1 ? HttpResponse.error() : written(body),
    )

    await act(async () => {
      await result.current.record(DRAFT)
    })
    expect(result.current).toMatchObject({
      failed: { reason: 'failed', ref: 'doc:word:1' },
      unwritten: true,
    })
    expect(doc()?.words).toEqual(['раз', 'два', 'три'])

    await act(async () => {
      await result.current.retry()
    })

    expect(sent).toHaveLength(2)
    expect(sent[1]?.request_id).toBe(sent[0]?.request_id)
    expect(result.current).toMatchObject({ failed: null, unwritten: false })
    expect(status()).toMatchObject({ kind: 'written' })
    await waitFor(() => expect(doc()).toEqual({ version: 2, words: ['раз', 'два', 'три'] }))
  })

  it('повтор снова без ответа — на карте по-прежнему одна правка, «Отменить правку» убирает её', async () => {
    const { result, doc } = setup(() => HttpResponse.error())

    await act(async () => {
      await result.current.record(DRAFT)
    })
    await act(async () => {
      await result.current.retry()
    })
    expect(doc()?.words).toEqual(['раз', 'два', 'три'])

    act(() => result.current.discard())

    expect(doc()).toEqual({ version: 1, words: ['раз', 'два'] })
    expect(result.current).toMatchObject({ failed: null, unwritten: false })
    expect(status()).toEqual({ kind: 'idle' })
  })

  it('повторять нечего — повтор ничего не шлёт', async () => {
    const { sent, result } = setup(written)

    await act(async () => {
      expect(await result.current.retry()).toBeNull()
    })

    expect(sent).toHaveLength(0)
  })

  it('документа нет в кеше — правка не уходит', async () => {
    const { sent, client, result } = setup(written)
    client.removeQueries({ queryKey: KEY })

    await act(async () => {
      expect(await result.current.record(DRAFT)).toBeNull()
    })

    expect(sent).toHaveLength(0)
    expect(result.current.failed?.reason).toBe('failed')
  })
})

it('recordChange: тело — правка, версия и ключ; ответ разбирается схемой', async () => {
  const seen: unknown[] = []
  server.use(
    http.post('/api/docs/2/changes', async ({ request }) => {
      seen.push(await request.json())
      return HttpResponse.json({ data: { n: 5, version: 5, state: 'допущение', items: [] } })
    }),
  )

  await expect(recordChange('/docs/2', DRAFT, 4, 'ключ')).resolves.toEqual({
    n: 5,
    version: 5,
    state: 'допущение',
    items: [],
  })
  expect(seen).toEqual([{ ...DRAFT, expected_version: 4, request_id: 'ключ' }])
})
