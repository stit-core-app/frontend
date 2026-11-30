import { db, setScenario, setupMockApi } from '@/shared/lib/testing'

setupMockApi('authenticated')

const getMap = (path: string) => fetch(`/api/v1/projects/${path}`, { credentials: 'include' })

describe('карты проекта', () => {
  it('GET отдаёт учебную карту клиники: адрес и содержимое по схеме слоя', async () => {
    const response = await getMap('clinic/maps/zapis-k-vrachu')

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      project: 'clinic',
      slug: 'zapis-k-vrachu',
      content: { xpm: 4, map: { name: 'Запись к врачу' } },
    })
  })

  it('чужая карта или проект — 404', async () => {
    expect((await getMap('clinic/maps/drugaya')).status).toBe(404)
    expect((await getMap('drugoy/maps/zapis-k-vrachu')).status).toBe(404)
  })

  it('без сессии и с завершённой сессией — 401', async () => {
    db.session.deleteMany({ where: {} })
    expect((await getMap('clinic/maps/zapis-k-vrachu')).status).toBe(401)

    setScenario('populated')
    expect((await getMap('clinic/maps/zapis-k-vrachu')).status).toBe(401)
  })
})
