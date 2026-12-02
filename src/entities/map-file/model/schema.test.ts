import { MapFilesResponseSchema, MapFileTextResponseSchema } from './schema'

const file = {
  name: 'map.yaml',
  path: 'docs/xpm/zapis-k-vrachu/map.yaml',
  role: 'map',
  writer: 'app',
  exists: true,
  size: 1024,
  modified_at: '2026-12-02T10:42:00Z',
  state: 'written',
}

const list = (data: Record<string, unknown>) => ({
  data: { map: 'zapis-k-vrachu', name: 'Запись к врачу', sync: 'ok', groups: [], ...data },
})

describe('MapFilesResponseSchema', () => {
  it('дерево папки карты: корень, запись и загрузка — необязательны', () => {
    const parsed = MapFilesResponseSchema.parse(
      list({
        root: '/home/user/strategy',
        written_at: '2026-12-02T10:42:00Z',
        loaded: { by: 'агент', at: '2026-11-29T10:00:00Z' },
        groups: [{ id: 'map', files: [file] }],
      }),
    ).data
    expect(parsed.groups).toEqual([{ id: 'map', files: [file] }])
    expect(parsed.root).toBe('/home/user/strategy')

    expect(MapFilesResponseSchema.parse(list({})).data).not.toHaveProperty('written_at')
  })

  it('пустые списки бэкенда (null) — пустые массивы', () => {
    const parsed = MapFilesResponseSchema.parse(
      list({ groups: [{ id: 'prep', files: null }] }),
    ).data
    expect(parsed.groups).toEqual([{ id: 'prep', files: [] }])
    expect(MapFilesResponseSchema.parse(list({ groups: null })).data.groups).toEqual([])
  })

  it('состояние, которого кабинет не знает, дерево не роняет', () => {
    const locked = { ...file, state: 'locked' }
    expect(
      MapFilesResponseSchema.parse(list({ groups: [{ id: 'map', files: [locked] }] })).data
        .groups[0]?.files[0]?.state,
    ).toBe('locked')
  })

  it.each(['app', 'app-build', 'findings', 'agent'])('кто пишет %s — ответ принят', (writer) => {
    const files = [{ ...file, writer }]
    expect(MapFilesResponseSchema.safeParse(list({ groups: [{ id: 'map', files }] })).success).toBe(
      true,
    )
  })

  it('у отсутствующего файла размер и время — null', () => {
    const missing = { ...file, exists: false, size: null, modified_at: null, state: 'missing' }
    expect(() =>
      MapFilesResponseSchema.parse(list({ groups: [{ id: 'map', files: [missing] }] })),
    ).not.toThrow()
  })

  it.each([
    ['состояние пустое', { groups: [{ id: 'map', files: [{ ...file, state: '' }] }] }],
    ['кто пишет вне списка', { groups: [{ id: 'map', files: [{ ...file, writer: 'user' }] }] }],
    ['папка вне списка', { groups: [{ id: 'export', files: [] }] }],
    ['сверка вне списка', { sync: 'unknown' }],
    ['пустой корень', { root: '' }],
    ['дробный размер', { groups: [{ id: 'map', files: [{ ...file, size: 1.5 }] }] }],
    ['отрицательный размер', { groups: [{ id: 'map', files: [{ ...file, size: -1 }] }] }],
  ])('%s — ответ не принят', (_, data) => {
    expect(MapFilesResponseSchema.safeParse(list(data)).success).toBe(false)
  })
})

describe('MapFileTextResponseSchema', () => {
  const text = {
    name: 'map.yaml',
    path: 'docs/xpm/zapis-k-vrachu/map.yaml',
    size: 0,
    modified_at: '2026-12-02T10:42:00Z',
    sha256: 'ab',
    state: 'changed',
    text: '',
  }

  it('файл текстом — пустой файл тоже файл', () => {
    expect(MapFileTextResponseSchema.parse({ data: text }).data).toEqual(text)
  })

  it('без текста или с пустым именем — не принят', () => {
    const { text: _, ...bare } = text
    expect(MapFileTextResponseSchema.safeParse({ data: bare }).success).toBe(false)
    expect(MapFileTextResponseSchema.safeParse({ data: { ...text, name: '' } }).success).toBe(false)
  })
})
