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

setupMockApi('populated')

// Документ правки в тесте — список слов с версией и отметкой загрузки; правка добавляет слово. Элемент правки —
// первое слово: правку можно повторить на свежем документе, пока первое слово то же.
interface Doc {
  version: number
  load: string | null
  words: string[]
}

const LOAD = '2026-11-29T10:00:00Z'
const START: Doc = { version: 1, load: LOAD, words: ['раз', 'два'] }
const WITH = ['раз', 'два', 'три']

const KEY = ['doc', 1] as const
const DRAFT = { action: 'add', target: { ref: 'doc:word:1' }, value: 'три' } as const

interface Sent {
  expected_version: number
  seen_load: string | null
  request_id: string
  action: string
}

const refusal = (status: number, code: string, detail = 'Причина.') =>
  HttpResponse.json({ status, code, detail }, { status })

function setup(respond: (sent: Sent, count: number) => Response | Promise<Response>) {
  const sent: Sent[] = []
  // Что отдаёт сервер: документ и доступен ли он.
  const served = { doc: START, down: false }
  server.use(
    http.get('/api/docs/1', () =>
      served.down ? HttpResponse.json(null, { status: 503 }) : HttpResponse.json(served.doc),
    ),
    http.post('/api/docs/1/changes', async ({ request }) => {
      const body = (await request.json()) as Sent
      sent.push(body)
      const response = await respond(body, sent.length)
      if (response.ok) {
        served.doc = {
          ...served.doc,
          version: body.expected_version + 1,
          words: [...served.doc.words, 'три'],
        }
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
        sameTarget: (before, now) => before.words[0] === now.words[0],
      }),
    { wrapper },
  )
  return { sent, client, result, served, doc: () => client.getQueryData<Doc>(KEY) }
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
    await waitFor(() => expect(doc()).toEqual({ ...START, version: 2, words: WITH }))
  })

  it('правка на месте сразу, до ответа; пока ответа нет — «записывается»', async () => {
    let answer: (value: Response) => void = () => undefined
    const { result, doc } = setup(() => new Promise<Response>((resolve) => (answer = resolve)))

    let pending: Promise<unknown> = Promise.resolve()
    act(() => {
      pending = result.current.record(DRAFT)
    })

    await waitFor(() => expect(doc()?.words).toEqual(WITH))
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

describe('правка не записана — она остаётся на карте', () => {
  it.each([
    ['место держит правка агента', 409, 'EXCHANGE_ELEMENT_LOCKED', 'locked'],
    ['файлы изменили мимо кабинета', 409, 'EXCHANGE_MAP_FILES_CHANGED', 'files'],
    ['правка рвёт ссылку', 422, 'EXCHANGE_REFERENCE_BROKEN', 'reference'],
    ['правка не по виду', 422, 'EXCHANGE_CHANGE_INVALID', 'rejected'],
  ])('%s — правка на карте, причина словами — у правки', async (_, code, reason, failure) => {
    const { result, doc } = setup(() => refusal(code, reason))

    let outcome: unknown = 'нет'
    await act(async () => {
      outcome = await result.current.record(DRAFT)
    })

    expect(outcome).toBeNull()
    expect(result.current.failed).toEqual({
      reason: failure,
      detail: 'Причина.',
      action: 'add',
      ref: 'doc:word:1',
    })
    expect(result.current.unwritten).toBe(true)
    expect(status()).toEqual({ kind: 'failed', failure })
    expect(doc()?.words).toEqual(WITH)
  })

  it('после отказа карта под правкой — та, что у сервера сейчас; сбой без ответа её не берёт', async () => {
    const refused = setup(() => refusal(409, 'EXCHANGE_ELEMENT_LOCKED'))
    refused.served.doc = { ...START, version: 4 }

    await act(async () => {
      await refused.result.current.record(DRAFT)
    })

    await waitFor(() => expect(refused.doc()).toEqual({ ...START, version: 4, words: WITH }))

    const lost = setup(() => HttpResponse.error())
    lost.served.doc = { ...START, version: 4 }

    await act(async () => {
      await lost.result.current.record(DRAFT)
    })

    expect(lost.client.isFetching({ queryKey: KEY })).toBe(0)
    expect(lost.doc()).toEqual({ ...START, words: WITH })
  })

  it('карта пришла с сервера заново — незаписанная правка снова поверх неё', async () => {
    const { result, doc, client, served } = setup(() => refusal(409, 'EXCHANGE_ELEMENT_LOCKED'))
    await act(async () => {
      await result.current.record(DRAFT)
    })
    served.doc = { ...START, version: 4, words: ['раз', 'два', 'четыре'] }

    await act(async () => {
      await client.refetchQueries({ queryKey: KEY })
    })

    expect(doc()).toEqual({ ...served.doc, words: ['раз', 'два', 'четыре', 'три'] })
  })

  it('пока правка не записана, новая не уходит', async () => {
    const { sent, result } = setup(() => refusal(409, 'EXCHANGE_ELEMENT_LOCKED'))
    await act(async () => {
      await result.current.record(DRAFT)
    })

    await act(async () => {
      expect(await result.current.record(DRAFT)).toBeNull()
    })

    expect(sent).toHaveLength(1)
  })

  it('правка ничего не меняет — она закрывается как записанная, карта приходит заново', async () => {
    const { result, doc, served } = setup(() => refusal(422, 'EXCHANGE_NOTHING_CHANGED'))
    served.doc = { ...START, version: 3 }

    await act(async () => {
      await result.current.record(DRAFT)
    })

    expect(result.current).toMatchObject({ failed: null, unwritten: false })
    expect(status()).toMatchObject({ kind: 'written' })
    await waitFor(() => expect(doc()).toEqual(served.doc))
  })

  it('сбой без ответа — «Повторить» шлёт правку с тем же ключом и записывает', async () => {
    const { sent, result, doc } = setup((body, count) =>
      count === 1 ? HttpResponse.error() : written(body),
    )

    await act(async () => {
      await result.current.record(DRAFT)
    })
    expect(result.current).toMatchObject({
      failed: { reason: 'failed', detail: undefined },
      unwritten: true,
    })
    expect(doc()?.words).toEqual(WITH)

    await act(async () => {
      await result.current.retry()
    })

    expect(sent).toHaveLength(2)
    expect(sent[1]?.request_id).toBe(sent[0]?.request_id)
    expect(result.current).toMatchObject({ failed: null, unwritten: false })
    expect(status()).toMatchObject({ kind: 'written' })
    await waitFor(() => expect(doc()).toEqual({ ...START, version: 2, words: WITH }))
  })

  it('повтор снова без ответа — на карте по-прежнему одна правка, «Отменить правку» убирает её', async () => {
    const { result, doc } = setup(() => HttpResponse.error())

    await act(async () => {
      await result.current.record(DRAFT)
    })
    await act(async () => {
      await result.current.retry()
    })
    expect(doc()?.words).toEqual(WITH)

    act(() => result.current.discard())

    expect(doc()).toEqual(START)
    expect(result.current).toMatchObject({ failed: null, unwritten: false })
    expect(status()).toEqual({ kind: 'idle' })
  })

  it('«Обновить карту» берёт документ с сервера, правка остаётся поверх него; отмена — к документу сервера', async () => {
    const { result, doc, served } = setup(() => refusal(409, 'EXCHANGE_MAP_FILES_CHANGED'))
    await act(async () => {
      await result.current.record(DRAFT)
    })
    served.doc = { ...START, version: 4, words: ['раз', 'два', 'четыре'] }

    await act(async () => {
      await result.current.refresh()
    })
    expect(doc()?.words).toEqual(['раз', 'два', 'четыре', 'три'])
    expect(result.current.unwritten).toBe(true)

    act(() => result.current.discard())

    expect(doc()).toEqual(served.doc)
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

describe('карту изменили, пока правка шла', () => {
  it.each([
    ['карту изменили', 'EXCHANGE_STALE_VERSION'],
    ['карту перезагрузили из файлов', 'EXCHANGE_MAP_VIEW_STALE'],
    ['id нового элемента заняли', 'EXCHANGE_ID_TAKEN'],
  ])('%s — кабинет обновляет карту и сам повторяет правку с её версией', async (_, code) => {
    const { sent, result, doc, served } = setup((body, count) =>
      count === 1 ? refusal(409, code) : written(body),
    )
    served.doc = { ...START, version: 5, load: '2026-12-02T09:00:00Z' }

    await act(async () => {
      await result.current.record(DRAFT)
    })
    await waitFor(() => expect(sent).toHaveLength(2))

    expect(sent[1]).toMatchObject({
      expected_version: 5,
      seen_load: '2026-12-02T09:00:00Z',
      request_id: sent[0]?.request_id,
    })
    await waitFor(() => expect(status()).toMatchObject({ kind: 'written' }))
    expect(result.current).toMatchObject({ failed: null, unwritten: false })
    await waitFor(() => expect(doc()).toMatchObject({ version: 6, words: WITH }))
  })

  it('повтор после обновления снова получил отказ — второй раз сам не повторяет: правка на карте, причина у неё', async () => {
    // Третий запрос сервер записал бы: повтор без конца кончается, а не висит.
    const { sent, result, doc } = setup((body, count) =>
      count <= 2 ? refusal(409, 'EXCHANGE_STALE_VERSION') : written(body),
    )

    await act(async () => {
      await result.current.record(DRAFT)
    })
    await waitFor(() => expect(result.current.failed?.reason).toBe('stale'))

    expect(sent).toHaveLength(2)
    expect(status()).toEqual({ kind: 'failed', failure: 'stale' })
    expect(doc()?.words).toEqual(WITH)
  })

  it('элемент правки за это время изменили — правку не повторяет: она на свежей карте, причина у неё', async () => {
    const { sent, result, doc, served } = setup(() => refusal(409, 'EXCHANGE_STALE_VERSION'))
    served.doc = { ...START, version: 5, words: ['один', 'два'] }

    await act(async () => {
      await result.current.record(DRAFT)
    })
    await waitFor(() => expect(result.current.failed?.reason).toBe('stale'))

    expect(sent).toHaveLength(1)
    expect(doc()).toEqual({ ...served.doc, words: ['один', 'два', 'три'] })
  })
})

describe('отмена записанной правки', () => {
  const UNDO = { action: 'undo', target: { ref: 'doc' }, value: 2 } as const

  it('номер последней своей записанной правки; после записанной отмены отменять нечего', async () => {
    const { result } = setup(written)
    expect(result.current.last).toBeNull()

    await act(async () => {
      await result.current.record(DRAFT)
    })
    expect(result.current.last).toBe(2)

    await act(async () => {
      await result.current.record(UNDO)
    })
    expect(result.current.last).toBeNull()
  })

  it('undo — отмена своей последней правки по номеру; отказ — его причина; отменять нечего — запроса нет', async () => {
    const { sent, result } = setup((body, count) =>
      count === 2 ? refusal(409, 'EXCHANGE_UNDO_UNAVAILABLE') : written(body),
    )
    await act(async () => {
      expect(await result.current.undo({ ref: 'doc' })).toBeNull()
    })
    expect(sent).toHaveLength(0)
    await act(async () => {
      await result.current.record(DRAFT)
    })

    await act(async () => {
      expect(await result.current.undo({ ref: 'doc' })).toBe('undo-unavailable')
    })

    expect(sent[1]).toMatchObject({ action: 'undo', target: { ref: 'doc' }, value: 2 })
  })

  it('что вернёт отмена, знает сервер: до ответа её на карте нет', async () => {
    let answer: (value: Response) => void = () => undefined
    const { result, doc } = setup(() => new Promise<Response>((resolve) => (answer = resolve)))

    let pending: Promise<unknown> = Promise.resolve()
    act(() => {
      pending = result.current.record(UNDO)
    })

    await waitFor(() => expect(status()).toEqual({ kind: 'saving' }))
    expect(doc()).toEqual(START)
    await act(async () => {
      answer(HttpResponse.json({ data: { n: 2, version: 2, state: null, items: [] } }))
      await pending
    })
  })

  it('отменять нечего — карта записана, как была: в шапке то, что было до отмены, правки дальше идут', async () => {
    const { sent, result } = setup((body, count) =>
      count === 2 ? refusal(409, 'EXCHANGE_UNDO_UNAVAILABLE') : written(body),
    )
    await act(async () => {
      await result.current.record(DRAFT)
    })
    const shown = status()

    await act(async () => {
      await result.current.record(UNDO)
    })

    expect(result.current).toMatchObject({
      failed: { reason: 'undo-unavailable', action: 'undo' },
      unwritten: false,
    })
    expect(status()).toBe(shown)
    await act(async () => {
      await result.current.record(DRAFT)
    })
    expect(sent).toHaveLength(3)
  })

  it('отмену не записали — её не держат и сами не повторяют: в шапке то, что было до отмены, карта с сервера', async () => {
    const { sent, client, result, served, doc } = setup((body, count) =>
      count === 2 ? refusal(409, 'EXCHANGE_STALE_VERSION') : written(body),
    )
    await act(async () => {
      await result.current.record(DRAFT)
    })
    await waitFor(() => expect(client.isFetching()).toBe(0))
    served.doc = { ...served.doc, version: 7, words: ['раз', 'два', 'три', 'четыре'] }
    const shown = status()

    await act(async () => {
      expect(await result.current.undo({ ref: 'doc' })).toBe('stale')
    })

    expect(result.current.unwritten).toBe(false)
    expect(status()).toBe(shown)
    await waitFor(() => expect(doc()).toEqual(served.doc))
    expect(sent).toHaveLength(2)
  })

  it('отмена ничего не меняет — она закрыта как записанная: отказа нет', async () => {
    const { result } = setup((body, count) =>
      count === 2 ? refusal(422, 'EXCHANGE_NOTHING_CHANGED') : written(body),
    )
    await act(async () => {
      await result.current.record(DRAFT)
    })

    await act(async () => {
      expect(await result.current.undo({ ref: 'doc' })).toBeNull()
    })

    expect(status()).toMatchObject({ kind: 'written' })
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

describe('столкновение', () => {
  const collided = (sent: Sent) =>
    HttpResponse.json({
      data: {
        n: sent.expected_version + 2,
        version: sent.expected_version + 2,
        state: 'столкновение',
        items: [
          {
            ref: 'doc:word:1',
            op: 'изменение',
            before: 'раз',
            after: 'три',
            current: 'один',
            change: { n: sent.expected_version + 1, by: 'Анна', at: '2026-12-03 00:40' },
          },
        ],
      },
    })

  it('правка легла в журнал, а не на карту: под ней карта сервера с прежней версией, отменять нечего', async () => {
    const { result, doc, served } = setup(collided)
    // Карта заново не приходит: в кеше — то, что оставила запись.
    served.down = true

    let outcome: unknown
    await act(async () => {
      outcome = await result.current.record(DRAFT)
    })

    expect(outcome).toMatchObject({ n: 3, state: 'столкновение', items: [{ current: 'один' }] })
    expect(doc()).toEqual(START)
    expect(result.current.collided).toMatchObject({
      n: 3,
      items: [{ after: 'три', change: { n: 2 } }],
    })
    expect(result.current.last).toBeNull()
    expect(result.current.unwritten).toBe(false)
    expect(status()).toMatchObject({ kind: 'written' })
  })

  it('следующая правка снимает столкновение прошлой — и записанная, и отказ', async () => {
    const { result } = setup((sent, count) =>
      count === 1 ? collided(sent) : refusal(409, 'EXCHANGE_MAP_STABLE'),
    )

    await act(async () => {
      await result.current.record(DRAFT)
    })
    expect(result.current.collided).not.toBeNull()

    await act(async () => {
      await result.current.record(DRAFT)
    })
    expect(result.current.collided).toBeNull()
    expect(result.current.failed?.reason).toBe('stable')
  })
})

describe('разбор столкновения', () => {
  interface Decided {
    n: string
    decision: string
    seen_load: string | null
    request_id: string
  }

  function decisions(respond: (body: Decided, count: number) => Response) {
    const bodies: Decided[] = []
    server.use(
      http.post('/api/docs/1/changes/:n/decision', async ({ request, params }) => {
        const body = { ...((await request.json()) as Omit<Decided, 'n'>), n: String(params.n) }
        bodies.push(body)
        return respond(body, bodies.length)
      }),
    )
    return bodies
  }

  const decided = (state: 'подтверждено' | 'отклонено') => (body: Decided) =>
    HttpResponse.json({
      data: { n: 4, version: 4, state: null, items: [], decided: { n: Number(body.n), state } },
    })

  const collided = (sent: Sent) =>
    HttpResponse.json({
      data: {
        n: sent.expected_version + 2,
        version: sent.expected_version + 2,
        state: 'столкновение',
        items: [],
      },
    })

  it('уходит с отметкой загрузки и ключом запроса; записан — «Записано», отменяют уже ответ, карта — с сервера заново', async () => {
    const { result, served, doc } = setup(written)
    const bodies = decisions(decided('подтверждено'))
    await act(async () => {
      await result.current.record(DRAFT)
    })
    expect(result.current.last).toBe(2)
    served.doc = { ...served.doc, version: 4, words: ['раз', 'пришедшее'] }

    let outcome: unknown
    await act(async () => {
      outcome = await result.current.decide(3, 'confirm')
    })

    expect(outcome).toBeNull()
    expect(bodies).toHaveLength(1)
    expect(bodies[0]).toMatchObject({ n: '3', decision: 'confirm', seen_load: LOAD })
    expect(bodies[0]?.request_id).toMatch(/^[\da-f-]{36}$/)
    expect(status()).toMatchObject({ kind: 'written' })
    expect(result.current.last).toBe(4)
    await waitFor(() =>
      expect(doc()).toEqual({ ...START, version: 4, words: ['раз', 'пришедшее'] }),
    )
  })

  it('отмена после ответа уходит на правку ответа: правка снова ждёт ответа, отменять больше нечего', async () => {
    const { sent, result } = setup(written)
    decisions(decided('отклонено'))
    await act(async () => {
      await result.current.decide(3, 'reject')
    })

    let outcome: unknown
    await act(async () => {
      outcome = await result.current.undo({ ref: 'doc:map' })
    })

    expect(outcome).toBeNull()
    expect(sent).toEqual([
      expect.objectContaining({ action: 'undo', value: 4, expected_version: 1 }),
    ])
    expect(result.current.last).toBeNull()
  })

  it('разобранное столкновение последней правки снимается с хука; отказ — причина и «Правка не записана»', async () => {
    const { result } = setup(collided)
    decisions((body, count) =>
      count === 1 ? decided('отклонено')(body) : refusal(409, 'EXCHANGE_CHANGE_DECIDED'),
    )
    await act(async () => {
      await result.current.record(DRAFT)
    })
    expect(result.current.collided).toMatchObject({ n: 3 })

    await act(async () => {
      await result.current.decide(3, 'reject')
    })
    expect(result.current.collided).toBeNull()

    let again: unknown
    await act(async () => {
      again = await result.current.decide(3, 'reject')
    })
    expect(again).toBe('decided')
    expect(status()).toEqual({ kind: 'failed', failure: 'decided' })
  })

  it('разбор другого столкновения не снимает столкновение последней правки', async () => {
    const { result } = setup(collided)
    decisions(decided('подтверждено'))
    await act(async () => {
      await result.current.record(DRAFT)
    })

    await act(async () => {
      await result.current.decide(7, 'confirm')
    })

    expect(result.current.collided).toMatchObject({ n: 3 })
  })
})
