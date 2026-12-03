import { z } from 'zod'
import { db, setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')

const idOf = (org: string) => db.project.findFirst({ where: { org: { equals: org } } })?.id ?? ''
const LIST = () => `/api/projects/${idOf('clinic')}/maps/zapis-k-vrachu/changes`
const PENDING = encodeURIComponent('допущение,столкновение')

const ListSchema = z.object({
  data: z.object({
    version: z.number(),
    counts: z.record(z.string(), z.number()),
    changes: z.array(
      z.object({
        n: z.number(),
        state: z.string().nullable(),
        decided: z.looseObject({ n: z.number() }).nullable(),
        items: z.array(z.object({ ref: z.string() })),
      }),
    ),
  }),
  page: z.number(),
  size: z.number(),
})

async function listed(query: string) {
  const response = await fetch(`${LIST()}${query}`, { credentials: 'include' })
  expect(response.status).toBe(200)
  return ListSchema.parse(await response.json())
}

const status = async (query: string) =>
  (await fetch(`${LIST()}${query}`, { credentials: 'include' })).status

// Запись в журнал — как у кабинета: правка карты и ответ на столкновение.
const post = (path: string, body: Record<string, unknown>) =>
  fetch(`${LIST()}${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      seen_load: '2026-11-29T10:00:00Z',
      request_id: crypto.randomUUID(),
      ...body,
    }),
  })
const rename = (value: string, seen: number) =>
  post('', {
    action: 'edit',
    target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
    value,
    expected_version: seen,
  })

beforeEach(() => {
  db.map.update({
    where: { map: { equals: 'zapis-k-vrachu' } },
    data: {
      pending: 2,
      locked: ['xpm:point:zapis-k-vrachu/3', 'xpm:point:zapis-k-vrachu/13.1'],
    },
  })
})

describe('лист правок карты в моке', () => {
  it('правки агента без ответа — допущения с их элементами; счётчики — по журналу', async () => {
    const body = await listed(`?state=${PENDING}&size=100`)

    expect(body.data.counts).toMatchObject({ pending: 2, assumed: 2, collisions: 0, matched: 2 })
    expect(
      body.data.changes.map(({ n, state, items }) => [n, state, items.map(({ ref }) => ref)]),
    ).toEqual([
      [1, 'допущение', ['xpm:point:zapis-k-vrachu/3']],
      [2, 'допущение', ['xpm:point:zapis-k-vrachu/13.1', 'xpm:map:zapis-k-vrachu']],
    ])
    expect(body).toMatchObject({ page: 1, size: 100 })
  })

  it('отбор по статусу и адресу; matched — под отбором, остальные счётчики — по всему журналу', async () => {
    const collisions = await listed(`?state=${encodeURIComponent('столкновение')}`)
    expect(collisions.data.changes).toEqual([])
    expect(collisions.data.counts).toMatchObject({ pending: 2, matched: 0 })

    const element = await listed(`?ref=${encodeURIComponent('xpm:point:zapis-k-vrachu/13.1')}`)
    expect(element.data.changes.map(({ n }) => n)).toEqual([2])
    expect(element.data.counts).toMatchObject({ matched: 1 })
  })

  it('порядок и страница: desc — с последних, size — сколько на странице', async () => {
    expect((await listed('?order=desc')).data.changes.map(({ n }) => n)).toEqual([2, 1])
    expect((await listed('?page=2&size=1')).data.changes.map(({ n }) => n)).toEqual([2])
  })

  it('журнал — после допущений: столкновение до ответа и после — с ответом и в своём счётчике', async () => {
    await rename('А', 7)
    await rename('В', 8)
    await rename('Б', 7)

    const open = await listed(`?state=${encodeURIComponent('столкновение')}`)
    expect(open.data.changes.map(({ n, decided }) => [n, decided])).toEqual([[10, null]])
    expect(open.data.counts).toMatchObject({ pending: 3, collisions: 1, rejected: 0 })

    expect((await post('/10/decision', { decision: 'reject' })).status).toBe(200)

    const closed = await listed(`?state=${encodeURIComponent('отклонено')}`)
    expect(closed.data.changes.map(({ n, decided }) => [n, decided?.n])).toEqual([[10, 11]])
    expect(closed.data.counts).toMatchObject({ pending: 2, collisions: 0, rejected: 1 })
  })

  it('без входа — 401, карты нет — 404', async () => {
    const missing = `/api/projects/${idOf('clinic')}/maps/net-takoj-karty/changes`
    expect((await fetch(missing, { credentials: 'include' })).status).toBe(404)

    db.session.deleteMany({ where: {} })
    expect(await status('')).toBe(401)
  })

  it('запрос не по схеме — 422: неизвестный статус, страница меньше 1, размер больше 100', async () => {
    expect(await status(`?state=${encodeURIComponent('черновик')}`)).toBe(422)
    expect(await status('?page=0')).toBe(422)
    expect(await status('?size=101')).toBe(422)
  })
})
