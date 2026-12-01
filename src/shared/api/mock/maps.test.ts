import { db, setScenario, setupMockApi } from '@/shared/lib/testing'

setupMockApi('authenticated')

const getMap = (path: string) => fetch(`/api/v1/projects/${path}`, { credentials: 'include' })

describe('карты проекта', () => {
  it('GET отдаёт учебную карту клиники: адрес и содержимое по схеме слоя', async () => {
    const response = await getMap('klinika/maps/zapis-k-vrachu')

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      project: 'klinika',
      slug: 'zapis-k-vrachu',
      content: { xpm: 4, map: { name: 'Запись к врачу' } },
    })
  })

  it('остальные карты проектов — новые: имя и статус из списка, дорожка без узлов', async () => {
    const response = await getMap('klinika/maps/zabor-biomateriala')

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      project: 'klinika',
      slug: 'zabor-biomateriala',
      content: {
        xpm: 4,
        map: { name: 'Забор биоматериала', modality: 'как есть', status: 'stable' },
        lanes: [{ id: 'uchastnik', name: 'Участник', kind: 'актор' }],
        nodes: [],
      },
    })
  })

  it('карта, которой нет, и карта другого проекта — 404', async () => {
    expect((await getMap('klinika/maps/drugaya')).status).toBe(404)
    expect((await getMap('stit-core/maps/zapis-k-vrachu')).status).toBe(404)
  })

  it('без сессии и с завершённой сессией — 401', async () => {
    db.session.deleteMany({ where: {} })
    expect((await getMap('klinika/maps/zapis-k-vrachu')).status).toBe(401)

    setScenario('populated')
    expect((await getMap('klinika/maps/zapis-k-vrachu')).status).toBe(401)
  })
})
