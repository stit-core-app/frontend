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

// Документ правки в тесте — список слов с версией и отметкой загрузки; правка добавляет слово.
interface Doc {
  version: number
  load: string | null
  words: string[]
}

const LOAD = '2026-11-29T10:00:00Z'
const START: Doc = { version: 1, load: LOAD, words: ['раз', 'два'] }

const KEY = ['doc', 1] as const
const DRAFT = { action: 'add', target: { ref: 'doc:word:1' }, value: 'три' } as const

interface Sent {
  expected_version: number
  seen_load: string | null
  request_id: string
  action: string
}

function setup(respond: (sent: Sent, count: number) => Response | Promise<Response>) {
  const sent: Sent[] = []
  let served: Doc = START
  // Сервер, который документ не отдаёт: после отказа карту с сервера не получить.
  const reach = { down: false }
  server.use(
    http.get('/api/docs/1', () =>
      reach.down ? HttpResponse.json(null, { status: 503 }) : HttpResponse.json(served),
    ),
    http.post('/api/docs/1/changes', async ({ request }) => {
      const body = (await request.json()) as Sent
      sent.push(body)
      const response = await respond(body, sent.length)
      if (response.ok) {
        served = { ...served, version: body.expected_version + 1, words: [...served.words, 'три'] }
      }
      return response
    }),
  )
  const client = createTestQueryClient()
  // Документ из кеша; его спрашивают заново после записи — ответ сервера тот, что он внёс.
  client.setQueryDefaults(KEY, {
    queryFn: async () => {
      const response = await fetch('/api/docs/1')
      if (!response.ok) throw new Error(`Документ не пришёл: ${response.status}`)
      return response.json() as Promise<Doc>
    },
  })
  client.setQueryData<Doc>(KEY, START)
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(
    () =>
      useRecordChange<Doc>({
        queryKey: KEY,
        path: () => Promise.resolve('/docs/1'),
        seenOf: (doc) => ({ version: doc.version, load: doc.load }),
        withVersion: (doc, version) => ({ ...doc, version }),
        apply: (doc, draft) => ({ ...doc, words: [...doc.words, String(draft.value)] }),
      }),
    { wrapper },
  )
  return { sent, client, result, reach, doc: () => client.getQueryData<Doc>(KEY) }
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
  it('правка уходит с версией и отметкой загрузки, которые видел кабинет, и ключом запроса; ответ — номер и новая версия', async () => {
    const { sent, result, doc } = setup(written)

    let outcome: unknown
    await act(async () => {
      outcome = await result.current.record(DRAFT)
    })

    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ ...DRAFT, expected_version: 1, seen_load: LOAD })
    expect(sent[0]?.request_id).toMatch(/^[\da-f-]{36}$/)
    expect(outcome).toEqual({ n: 2, version: 2, state: null, items: [] })
    expect(status()).toMatchObject({ kind: 'written' })
    await waitFor(() =>
      expect(doc()).toEqual({ ...START, version: 2, words: ['раз', 'два', 'три'] }),
    )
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
    ['карту изменили', 409, 'EXCHANGE_STALE_VERSION', 'stale'],
    ['место держит правка агента', 409, 'EXCHANGE_ELEMENT_LOCKED', 'locked'],
    ['файлы изменили мимо кабинета', 409, 'EXCHANGE_MAP_FILES_CHANGED', 'files'],
    ['правка рвёт ссылку', 422, 'EXCHANGE_REFERENCE_BROKEN', 'reference'],
  ])(
    '%s — правка уходит с карты сразу, не ждёт карты с сервера',
    async (_, code, reason, failure) => {
      const { result, doc, reach } = setup(() =>
        HttpResponse.json({ status: code, code: reason, detail: 'Причина.' }, { status: code }),
      )
      reach.down = true

      let outcome: unknown = 'нет'
      await act(async () => {
        outcome = await result.current.record(DRAFT)
      })

      expect(outcome).toBeNull()
      expect(result.current.failed).toEqual({
        reason: failure,
        detail: 'Причина.',
        ref: 'doc:word:1',
      })
      expect(result.current.unwritten).toBe(false)
      expect(status()).toEqual({ kind: 'failed', failure })
      expect(doc()).toEqual(START)
    },
  )

  it('правка ничего не меняет — она закрывается как записанная, карта приходит заново', async () => {
    const { result, doc } = setup(() =>
      HttpResponse.json({ status: 422, code: 'EXCHANGE_NOTHING_CHANGED' }, { status: 422 }),
    )

    await act(async () => {
      await result.current.record(DRAFT)
    })

    expect(result.current).toMatchObject({ failed: null, unwritten: false })
    expect(status()).toMatchObject({ kind: 'written' })
    await waitFor(() => expect(doc()).toEqual(START))
  })

  it('сбой без ответа — правка остаётся на карте; «Повторить» шлёт её с тем же ключом и записывает', async () => {
    const { sent, result, doc } = setup((body, count) =>
      count === 1 ? HttpResponse.error() : written(body),
    )

    await act(async () => {
      await result.current.record(DRAFT)
    })
    expect(result.current).toMatchObject({
      failed: { reason: 'failed', detail: undefined, ref: 'doc:word:1' },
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
    await waitFor(() =>
      expect(doc()).toEqual({ ...START, version: 2, words: ['раз', 'два', 'три'] }),
    )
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

    expect(doc()).toEqual(START)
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

it('recordChange: тело — правка, версия, отметка загрузки и ключ; ответ разбирается схемой', async () => {
  const seen: unknown[] = []
  server.use(
    http.post('/api/docs/2/changes', async ({ request }) => {
      seen.push(await request.json())
      return HttpResponse.json({ data: { n: 5, version: 5, state: 'допущение', items: [] } })
    }),
  )

  await expect(recordChange('/docs/2', DRAFT, { version: 4, load: null }, 'ключ')).resolves.toEqual(
    { n: 5, version: 5, state: 'допущение', items: [] },
  )
  expect(seen).toEqual([{ ...DRAFT, expected_version: 4, seen_load: null, request_id: 'ключ' }])
})
