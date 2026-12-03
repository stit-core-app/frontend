import { z } from 'zod'
import { db, setupMockApi } from '@/shared/lib/testing'
import { AGENT_ITEMS } from './seeds/agent'

setupMockApi('populated')

const LOAD = '2026-11-29T10:00:00Z'
const POINT = 'xpm:point:zapis-k-vrachu'
const MAP = 'xpm:map:zapis-k-vrachu'
const idOf = (org: string) => db.project.findFirst({ where: { org: { equals: org } } })?.id ?? ''
const CLINIC = () => `/api/projects/${idOf('clinic')}/maps/zapis-k-vrachu`

const post = (path: string, body: Record<string, unknown>) =>
  fetch(`${CLINIC()}${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ seen_load: LOAD, request_id: crypto.randomUUID(), ...body }),
  })
const decide = (n: number, decision: string, key = crypto.randomUUID()) =>
  post(`/changes/${n}/decision`, { decision, request_id: key })
const change = (body: Record<string, unknown>) => post('/changes', body)
const undo = (n: number, seen: number) =>
  change({ action: 'undo', target: { ref: MAP }, value: n, expected_version: seen })
const rename = (id: string, value: string, seen: number) =>
  change({
    action: 'edit',
    target: { ref: `${POINT}/${id}`, field: 'name' },
    value,
    expected_version: seen,
  })

const json = async (response: Response): Promise<unknown> => response.json()
const ViewSchema = z.object({
  data: z.object({
    version: z.number(),
    content: z.object({
      nodes: z.array(z.looseObject({ id: z.string() })),
      links: z.array(z.looseObject({ from: z.string(), to: z.string() })),
    }),
    pending: z.array(z.looseObject({ n: z.number(), state: z.string() })),
    locked: z.array(z.string()),
  }),
})
const view = async () =>
  ViewSchema.parse(await json(await fetch(CLINIC(), { credentials: 'include' }))).data
const node = async (id: string) => (await view()).content.nodes.find((item) => item.id === id)
const ListSchema = z.object({
  data: z.object({
    changes: z.array(z.looseObject({ n: z.number(), state: z.string().nullable() })),
  }),
})
const listed = async () =>
  ListSchema.parse(
    await json(await fetch(`${CLINIC()}/changes?size=100`, { credentials: 'include' })),
  ).data.changes

// Допущения агента: 1 — связь точки 3 с формулировкой-допущением, 2 — точка 13.1 с её линиями, 3 — убрать идеи
// точки 10.
const seeded = (ref: string) => AGENT_ITEMS.get(ref) ?? []
const CLAIMED = { ref: 'ajtbd:job:popast-k-vrachu-v-udobnoe-vremya', rel: 'раскрывает' }
const SOURCE = { ref: 'hm:hypothesis:clinic/Г-1', rel: 'источник' }

function edit(id: string, field: string, value: unknown) {
  const row = db.map.findFirst({ where: { map: { equals: 'zapis-k-vrachu' } } })
  const content = z
    .looseObject({ nodes: z.array(z.looseObject({ id: z.string() })) })
    .parse(row?.content ? JSON.parse(row.content) : {})
  const nodes = content.nodes.map((item) => (item.id === id ? { ...item, [field]: value } : item))
  db.map.update({
    where: { map: { equals: 'zapis-k-vrachu' } },
    data: { content: JSON.stringify({ ...content, nodes }) },
  })
}

beforeEach(async () => {
  db.map.update({
    where: { map: { equals: 'zapis-k-vrachu' } },
    data: { pending: 3, locked: [`${POINT}/3`, `${POINT}/13.1`, `${POINT}/10`] },
  })
  // Карта записана целиком — дальше её правят мимо кабинета, как файлы в стратегии.
  await rename('1', 'Хочу к врачу', 7)
})

describe('ответ на допущение агента', () => {
  it('подтвердить: формулировка связи подтверждена подписью и временем, элементы — след как есть', async () => {
    const response = await decide(1, 'confirm')

    expect(await json(response)).toEqual({
      data: {
        n: 9,
        version: 9,
        state: null,
        items: seeded(`${POINT}/3`),
        decided: { n: 1, state: 'подтверждено' },
      },
    })
    const at: unknown = expect.any(String)
    const refs = z
      .array(z.looseObject({ claim: z.unknown().optional() }))
      .parse((await node('3'))?.refs)
    expect(refs).toMatchObject([CLAIMED, SOURCE])
    expect(refs.map(({ claim }) => claim)).toEqual([
      { state: 'подтверждено', by: 'Я', at, origin: 'агент' },
      undefined,
    ])
    const map = await view()
    expect(map.pending.map(({ n }) => n)).toEqual([2, 3])
    expect(map.locked).not.toContain(`${POINT}/3`)
    expect((await listed()).find(({ n }) => n === 1)).toMatchObject({
      state: 'подтверждено',
      decided: { n: 9, by: 'Я', from: 'допущение' },
    })
  })

  it('ответ виден и в списке проектов: правок без ответа у проекта на одну меньше', async () => {
    const ProjectsSchema = z.object({ data: z.array(z.object({ pending: z.number() })) })
    const pending = async () =>
      ProjectsSchema.parse(
        await json(await fetch('/api/projects?org=clinic', { credentials: 'include' })),
      ).data.map((project) => project.pending)
    expect(await pending()).toEqual([3])

    await decide(1, 'reject')

    expect(await pending()).toEqual([2])
  })

  it('подтвердить удаление: до ответа оно не действовало, теперь встаёт на карту', async () => {
    expect(await node('10')).toHaveProperty('ideas')

    expect((await decide(3, 'confirm')).status).toBe(200)

    expect(await node('10')).not.toHaveProperty('ideas')
  })

  it('подтвердить без удалений и связей: карта прежняя, только версия', async () => {
    const before = await view()

    expect((await decide(2, 'confirm')).status).toBe(200)

    const after = await view()
    expect(after.content).toEqual(before.content)
    expect(after.version).toBe(before.version + 1)
  })

  it('отклонить добавление: точка уходит вместе с её линиями, элементы — обратные', async () => {
    const response = await decide(2, 'reject')

    const [added, links] = seeded(`${POINT}/13.1`)
    expect(await json(response)).toMatchObject({
      data: {
        items: [
          { ref: MAP, field: 'links', op: 'изменение', before: links?.after, after: links?.before },
          { ref: `${POINT}/13.1`, op: 'удаление', before: added?.after },
        ],
        decided: { n: 2, state: 'отклонено' },
      },
    })
    const map = await view()
    expect(map.content.nodes.map(({ id }) => id)).not.toContain('13.1')
    expect(map.content.links.some(({ from, to }) => from === '13.1' || to === '13.1')).toBe(false)
  })

  it('отклонить изменение: связи точки — как до агента; повтор ключа — тот же ответ', async () => {
    const key = crypto.randomUUID()

    const response = await decide(1, 'reject', key)
    const again = await decide(1, 'reject', key)

    expect(await json(again)).toEqual(await json(response))
    expect((await node('3'))?.refs).toMatchObject([SOURCE])
    expect((await view()).version).toBe(9)
  })

  it('отклонить одни удаления: карта прежняя, элементы — след как есть', async () => {
    const response = await decide(3, 'reject')

    expect(await json(response)).toMatchObject({
      data: { items: seeded(`${POINT}/10`), decided: { n: 3, state: 'отклонено' } },
    })
    expect(await node('10')).toHaveProperty('ideas')
  })

  it('место изменили после допущения — отклонить нельзя: 409 ELEMENT_CHANGED, допущение ждёт ответа', async () => {
    edit('3', 'refs', [SOURCE])

    const response = await decide(1, 'reject')

    expect(await json(response)).toMatchObject({ status: 409, code: 'EXCHANGE_ELEMENT_CHANGED' })
    expect((await view()).pending.map(({ n }) => n)).toContain(1)
  })
})

describe('отмена ответа', () => {
  it('карта — к виду до ответа, правка снова допущение и держит место; вторая отмена — 409', async () => {
    await decide(1, 'reject')

    const response = await undo(9, 9)

    expect(await json(response)).toMatchObject({
      data: {
        n: 10,
        version: 10,
        state: null,
        items: [
          {
            ref: `${POINT}/3`,
            field: 'refs',
            op: 'изменение',
            after: seeded(`${POINT}/3`)[0]?.after,
          },
        ],
      },
    })
    expect((await node('3'))?.refs).toMatchObject([CLAIMED, SOURCE])
    const map = await view()
    expect(map.pending.find(({ n }) => n === 1)).toMatchObject({ state: 'допущение' })
    expect(map.locked).toContain(`${POINT}/3`)
    const list = await listed()
    expect(list.find(({ n }) => n === 1)).toMatchObject({ state: 'допущение', decided: null })
    expect(list.find(({ n }) => n === 9)).toMatchObject({
      action: 'reject',
      state: null,
      decides: [],
    })

    expect(await json(await undo(9, 10))).toMatchObject({
      status: 409,
      code: 'EXCHANGE_UNDO_UNAVAILABLE',
    })
  })

  it('отмена подтверждения: удалённое возвращается, формулировка — снова допущение', async () => {
    await decide(3, 'confirm')
    await decide(1, 'confirm')

    expect((await undo(10, 10)).status).toBe(200)
    expect((await node('3'))?.refs).toEqual(seeded(`${POINT}/3`)[0]?.after)
    expect(await json(await undo(9, 11))).toMatchObject({ code: 'EXCHANGE_UNDO_UNAVAILABLE' })
  })

  it('отмена удаления, которое подтвердили: идеи точки снова на карте', async () => {
    await decide(3, 'confirm')

    expect((await undo(9, 9)).status).toBe(200)

    expect(await node('10')).toHaveProperty('ideas', seeded(`${POINT}/10`)[0]?.before)
    expect((await view()).pending.map(({ n }) => n)).toContain(3)
  })

  it('отмена следа: карта прежняя, элементы — разбора как есть', async () => {
    await decide(2, 'confirm')
    const before = await view()

    const response = await undo(9, 9)

    expect(await json(response)).toMatchObject({ data: { items: seeded(`${POINT}/13.1`) } })
    expect((await view()).content).toEqual(before.content)
    expect((await view()).pending.map(({ n }) => n)).toContain(2)
    // След не меняет карту: правка с вида до ответа с ним не сталкивается — место держит допущение.
    expect(await json(await rename('13.1', 'Письмо с результатом', 8))).toMatchObject({
      status: 409,
      code: 'EXCHANGE_ELEMENT_LOCKED',
    })
  })

  it('отмена разбора столкновения: действующее возвращается, столкновение снова ждёт выбора', async () => {
    await rename('2', 'А', 8)
    await rename('2', 'Б', 8)
    expect((await decide(10, 'confirm')).status).toBe(200)
    expect(await node('2')).toMatchObject({ name: 'Б' })

    expect((await undo(11, 11)).status).toBe(200)

    expect(await node('2')).toMatchObject({ name: 'А' })
    expect((await view()).pending.find(({ n }) => n === 10)).toMatchObject({
      state: 'столкновение',
    })
  })

  it('элементы ответа изменили после него — отмена 409 ELEMENT_CHANGED', async () => {
    await decide(1, 'reject')
    edit('3', 'refs', [])

    const response = await undo(9, 9)

    expect(await json(response)).toMatchObject({ status: 409, code: 'EXCHANGE_ELEMENT_CHANGED' })
  })
})
