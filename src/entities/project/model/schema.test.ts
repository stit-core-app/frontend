import { MapCardListSchema, MapCardSchema, ProjectListSchema, toProjectMap } from './schema'

const card = {
  map: 'zapis',
  name: 'Запись к врачу',
  status: 'draft',
  modality: 'как будет',
  version: 3,
  folder: { access: 'editable', sync: 'ok' },
  pending_count: 2,
}

describe('MapCardSchema', () => {
  it.each(['draft', 'stable'])('принимает статус %s', (status) => {
    expect(MapCardSchema.parse({ ...card, status })).toMatchObject({ status })
  })

  it('ссылка — проект, где живёт карта; у своей карты ссылки нет', () => {
    const link = { project: 'id-stit-core', org: 'stit-core' }
    expect(MapCardSchema.parse({ ...card, default: true, link })).toMatchObject({
      link: { org: 'stit-core' },
    })
    expect(MapCardSchema.parse({ ...card, default: false })).not.toHaveProperty('link')
  })

  it('последней правки и числа неразобранных нет — правок нет', () => {
    const { pending_count: _, ...bare } = card
    expect(MapCardSchema.parse(bare)).toMatchObject({ pending_count: 0 })
    expect(MapCardSchema.parse(bare)).not.toHaveProperty('last_change')
  })

  it.each([
    ['статус не из схемы слоя', { status: 'readonly' }],
    ['модальность не из схемы слоя', { modality: 'как было' }],
    ['без модальности', { modality: undefined }],
    ['доступ не из списка бэкенда', { folder: { access: 'write' } }],
    ['пустая папка', { map: '' }],
    ['пустое имя', { name: '' }],
    ['версия дробью', { version: 1.5 }],
    ['неразобранных меньше нуля', { pending_count: -1 }],
    ['ссылка без проекта', { link: { org: '' } }],
  ])('отвергает: %s', (_, patch) => {
    expect(MapCardSchema.safeParse({ ...card, ...patch }).success).toBe(false)
  })
})

describe('списки', () => {
  it('пустой список бэкенд отдаёт как null — это пустой список', () => {
    expect(ProjectListSchema.parse({ data: null, page: 1, size: 20, total: 0 })).toEqual({
      data: [],
      total: 0,
    })
    expect(MapCardListSchema.parse({ data: null })).toEqual({ data: [], total: 0 })
  })

  it('страница меньше списка — всего из ответа; без него — сколько на странице', () => {
    expect(MapCardListSchema.parse({ data: [card], page: 1, size: 1, total: 150 })).toMatchObject({
      total: 150,
    })
    expect(MapCardListSchema.parse({ data: [card, card] })).toMatchObject({ total: 2 })
  })

  it('проект без org, id или состояния — не проект', () => {
    for (const project of [
      { id: '', org: 'klinika', name: 'Клиника', state: 'active' },
      { id: '1', org: '', name: 'Клиника', state: 'active' },
      { id: '1', org: 'klinika', name: 'Клиника', state: 'deleted' },
    ]) {
      expect(ProjectListSchema.safeParse({ data: [project] }).success).toBe(false)
    }
  })
})

describe('toProjectMap', () => {
  it('папка — адрес карты, модальность — из паспорта, доступ «только чтение» — флаг, правки — число и последняя', () => {
    const parsed = MapCardSchema.parse({
      ...card,
      folder: { access: 'read-only', sync: 'ok' },
      last_change: { at: '2026-11-30 18:40', by: 'агент' },
    })

    expect(toProjectMap(parsed)).toEqual({
      slug: 'zapis',
      name: 'Запись к врачу',
      status: 'draft',
      modality: 'как будет',
      readOnly: true,
      version: 3,
      pending: 2,
      lastChange: { at: '2026-11-30 18:40', by: 'агент' },
    })
    expect(toProjectMap(MapCardSchema.parse(card))).toMatchObject({ readOnly: false })
  })
})
