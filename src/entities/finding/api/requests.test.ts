import {
  createTestQueryClient,
  db,
  HttpResponse,
  http,
  server,
  setupMockApi,
} from '@/shared/lib/testing'
import {
  answerFinding,
  findingsPath,
  mapFindingsQueryKey,
  mapFindingsQueryOptions,
} from './requests'

setupMockApi('populated')

const clinicId = () => db.project.findFirst({ where: { org: { equals: 'clinic' } } })?.id ?? ''
const LOADED = '2026-11-29T10:00:00Z'
const path = () => `/projects/${clinicId()}/maps/zapis-k-vrachu/findings`

describe('mapFindingsQueryOptions', () => {
  it('находки карты по id проекта этой базы — под ключом адреса кабинета', async () => {
    const client = createTestQueryClient()

    const data = await client.fetchQuery(mapFindingsQueryOptions('clinic', 'zapis-k-vrachu'))

    expect(data.open).toBe(4)
    expect(data.check).toEqual({ checked_at: '2026-12-03T01:41:07Z', revision: 12 })
    expect(data.findings.map(({ code }) => code)).toEqual([
      'XPM-E07',
      'XPM-W12',
      'XPM-A12',
      'CTX-L02',
      'XPM-A05',
    ])
    expect(client.getQueryData(mapFindingsQueryKey('clinic', 'zapis-k-vrachu'))).toBe(data)
  })

  it('проекта нет — 404 без запроса находок', async () => {
    const client = createTestQueryClient()
    await expect(findingsPath(client, 'nobody', 'zapis-k-vrachu')).rejects.toMatchObject({
      status: 404,
    })
  })
})

describe('answerFinding', () => {
  it('ответ по ключу находки: поле — null, если его нет; причина — только непустая', async () => {
    const bodies: unknown[] = []
    server.use(
      http.post(`/api${path()}/answer`, async ({ request }) => {
        bodies.push(await request.json())
        return HttpResponse.json({
          data: {
            kind: 'check',
            code: 'XPM-W12',
            ref: 'xpm:point:zapis-k-vrachu/8',
            audit: 'xpm.py',
            lens: 'check',
            severity: 'предупреждение',
            title: 'Строка утилиты',
            at: '2026-12-03T01:41:07Z',
            state: 'править',
            decided: { by: 'Аналитик', at: '2026-12-03T05:00:00Z' },
            closing: 'answer',
          },
        })
      }),
    )
    const key = { code: 'XPM-W12', ref: 'xpm:point:zapis-k-vrachu/8' }

    const next = await answerFinding(path(), key, 'править', '', LOADED)
    await answerFinding(path(), { ...key, field: 'name' }, 'принята', 'Так задумано', null)

    expect(next.state).toBe('править')
    expect(bodies).toEqual([
      { ...key, field: null, answer: 'править', seen_load: LOADED },
      { ...key, field: 'name', answer: 'принята', why: 'Так задумано', seen_load: null },
    ])
  })

  it('отказ сервера — ошибка с кодом', async () => {
    await expect(
      answerFinding(
        path(),
        { code: 'XPM-E07', ref: 'xpm:point:zapis-k-vrachu/14' },
        'править',
        '',
        LOADED,
      ),
    ).rejects.toMatchObject({ status: 409, code: 'FINDING_ANSWER_NOT_ALLOWED' })
  })
})
