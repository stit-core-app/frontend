import { ProjectMapSchema, ProjectSchema } from './schema'

const map = { slug: 'zapis', name: 'Запись к врачу', status: 'draft', readOnly: false }

describe('ProjectMapSchema', () => {
  it.each(['draft', 'stable'])('принимает статус %s', (status) => {
    expect(ProjectMapSchema.parse({ ...map, status })).toEqual({ ...map, status })
  })

  it.each([
    ['статус не из схемы слоя', { status: 'readonly' }],
    ['доступ не указан', { readOnly: undefined }],
    ['пустой адрес', { slug: '' }],
    ['пустое имя', { name: '' }],
  ])('отвергает: %s', (_, patch) => {
    expect(ProjectMapSchema.safeParse({ ...map, ...patch }).success).toBe(false)
  })
})

describe('ProjectSchema', () => {
  it('принимает проект с картами и без карт', () => {
    for (const maps of [[map], []]) {
      const project = { slug: 'klinika', name: 'Клиника', maps }
      expect(ProjectSchema.parse(project)).toEqual(project)
    }
  })

  it.each([
    ['пустой адрес', { slug: '' }],
    ['пустое имя', { name: '' }],
    ['карты не списком', { maps: null }],
  ])('отвергает: %s', (_, patch) => {
    const project = { slug: 'klinika', name: 'Клиника', maps: [], ...patch }
    expect(ProjectSchema.safeParse(project).success).toBe(false)
  })
})
