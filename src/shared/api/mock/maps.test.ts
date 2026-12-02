import { db, setScenario, setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')

const idOf = (org: string) => db.project.findFirst({ where: { org: { equals: org } } })?.id ?? ''
const getMap = (org: string, map: string) =>
  fetch(`/api/projects/${idOf(org) || org}/maps/${map}`, { credentials: 'include' })

describe('карта проекта', () => {
  it('GET отдаёт учебную карту клиники: папка, версия, доступ, правки и файл слоя в JSON', async () => {
    const response = await getMap('klinika', 'zapis-k-vrachu')

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      data: {
        map: 'zapis-k-vrachu',
        name: 'Запись к врачу',
        status: 'draft',
        version: 7,
        folder: { access: 'editable', sync: 'ok' },
        content: { xpm: 4, map: { name: 'Запись к врачу' } },
        pending: [
          { n: 1, by: 'агент', at: '2026-11-30 18:40', state: 'допущение', refs: [] },
          { n: 2 },
        ],
        locked: [],
      },
    })
  })

  it('остальные карты проектов — новые: имя и статус из списка, дорожка без узлов', async () => {
    const response = await getMap('klinika', 'zabor-biomateriala')

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      data: {
        map: 'zabor-biomateriala',
        pending: [],
        content: {
          xpm: 4,
          map: { name: 'Забор биоматериала', modality: 'как есть', status: 'stable' },
          lanes: [{ id: 'uchastnik', name: 'Участник', kind: 'актор' }],
          nodes: [],
        },
      },
    })
  })

  it('карта, которой нет, карта другого проекта и проект не по id — 404', async () => {
    expect((await getMap('klinika', 'drugaya')).status).toBe(404)
    expect((await getMap('stit-core', 'zapis-k-vrachu')).status).toBe(404)
    expect((await getMap('net-takogo', 'zapis-k-vrachu')).status).toBe(404)
  })

  it('без входа и с завершённым входом — 401', async () => {
    db.session.deleteMany({ where: {} })
    expect((await getMap('klinika', 'zapis-k-vrachu')).status).toBe(401)

    setScenario('populated', { signedIn: false })
    expect((await getMap('klinika', 'zapis-k-vrachu')).status).toBe(401)
  })
})
