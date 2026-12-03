import { type XpmMap, XpmMapSchema } from '../model/schema'
import { type SearchPart, searchMap, searchWords } from './search'

const LONG =
  'Пациент долго листает страницу клиники, сравнивает цены и часы приёма, пишет в чат и ждёт ответа оператора про свободное окно у терапевта'

const MAP: XpmMap = XpmMapSchema.parse({
  xpm: 4,
  map: { name: 'Запись', modality: 'как есть', status: 'draft' },
  lanes: [
    { id: 'p', name: 'Пациент', kind: 'актор' },
    { id: 'r', name: 'Регистратура', kind: 'агент', note: 'принимает звонки' },
  ],
  channels: [{ id: 'tel', name: 'Телефон' }],
  nodes: [
    {
      id: '1',
      type: 'point',
      lane: 'p',
      name: 'Выбор врача',
      optional: true,
      note: 'смотрит отзывы врача',
      in: [{ text: 'отзывы на сайте', channel: 'tel' }],
      actions: ['читает отзывы', 'сравнивает отзывы'],
      thoughts: ['верить ли отзывам'],
      out: ['отзывы прочитаны'],
      barriers: [{ text: 'мало отзывов', remedies: [{ text: 'звонок другу', status: 'строим' }] }],
      table: { columns: ['Условие'], rows: [{ cells: ['полис'], verdict: 'бесплатно' }] },
    },
    { id: '2', type: 'point', lane: 'p', name: 'Счёт выставлен', note: LONG },
    { id: 'Т1', type: 'trigger', lane: 'r', name: 'Есть полис?', note: 'спрашивает регистратор' },
    { id: 'С1', type: 'event', lane: 'r', name: 'Запись в МИС' },
  ],
  links: [
    { from: '1', to: 'Т1', type: 'ток', label: 'если записан' },
    { from: '1', to: 'нет', type: 'ток', label: 'если записан' },
  ],
  zones: [
    { id: 'z1', kind: 'серая зона', from: '1', to: '2', lanes: ['r'], note: 'кто сверяет полис' },
    { id: 'z2', kind: 'белое пятно', from: 'Т1', to: 'Т1' },
  ],
})

const keys = (query: string) => searchMap(MAP, query)?.map((row) => row.key)
const text = (parts: readonly SearchPart[]) =>
  parts.map((part) => (part.hit ? `[${part.text}]` : part.text)).join('')

describe('searchWords', () => {
  it('слова без знаков по краям и без повторов; одна буква не ищется, цифра — номер', () => {
    expect(searchWords('  «Врач», врач ё-моё a 5 ')).toEqual(['врач', 'е-мое', '5'])
  })
})

describe('searchMap', () => {
  it('пустой запрос или одна буква — искать нечего', () => {
    expect(searchMap(MAP, '')).toBeNull()
    expect(searchMap(MAP, ' в ')).toBeNull()
  })

  it('по имени и полям: совпадение отмечено, порядок — дорожки, знаки, линии, зоны', () => {
    const rows = searchMap(MAP, 'рег') ?? []
    // Событие — по дорожке, триггер — по уточнению, зона — по своей дорожке.
    expect(rows.map((row) => row.key)).toEqual(['lane-r', 'trigger-Т1', 'event-С1', 'zone-z1'])
    expect(text(rows[0]?.name ?? [])).toBe('[Рег]истратура')
    expect(rows[0]?.target).toEqual({ kind: 'lane', id: 'r' })
    expect(rows[1]?.target).toEqual({ kind: 'node', id: 'Т1' })
    expect(rows[1]?.sign).toBe('trigger')
  })

  it('все слова запроса — в одном элементе, в имени или полях; ё — как е', () => {
    expect(keys('выбор отзывы')).toEqual(['point-1'])
    expect(keys('выбор регистратор')).toEqual([])
    expect(keys('счет')).toEqual(['point-2'])
  })

  it('номер находит свой узел: с начала, у события хватает цифры, латинская c — русская', () => {
    expect(keys('2')).toEqual(['point-2'])
    expect(keys('c1')).toEqual(['event-С1'])
    expect(keys('1')).toEqual(['point-1', 'trigger-Т1', 'event-С1'])
  })

  it('у строки — два поля с отрывком, с большим числом слов первыми; остальные подписи — «И ещё»', () => {
    const [row] = searchMap(MAP, 'отзыв') ?? []
    expect(row?.hits.map((hit) => hit.label)).toEqual(['Вход', 'Действия'])
    expect(text(row?.hits[0]?.parts ?? [])).toBe('Телефон: [отзыв]ы на сайте')
    expect(row?.more).toEqual(['Барьеры', 'Выход', 'Мысли', 'Уточнение'])
    const [both] = searchMap(MAP, 'отзыв врача') ?? []
    expect(both?.hits.map((hit) => hit.label)).toEqual(['Уточнение', 'Вход'])
    expect(text(both?.name ?? [])).toBe('Выбор [врача]')
  })

  it('таблица решений и средство барьера — поля блока', () => {
    expect(keys('бесплатно')).toEqual(['point-1'])
    expect(keys('другу')).toEqual(['point-1'])
  })

  it('длинное поле — отрывком: совпадение у начала, края — между словами', () => {
    const [row] = searchMap(MAP, 'терапевта') ?? []
    const excerpt = text(row?.hits[0]?.parts ?? [])
    expect(excerpt.startsWith('… ')).toBe(true)
    expect(excerpt).toContain('[терапевта]')
    expect(excerpt.length).toBeLessThan(LONG.length)
    const [start] = searchMap(MAP, 'долго') ?? []
    const head = text(start?.hits[0]?.parts ?? [])
    expect(head.startsWith('Пациент [долго]')).toBe(true)
    expect(head.endsWith(' …')).toBe(true)
  })

  it('линию находят по её полям, не по именам концов; линии без узла на карте нет', () => {
    const rows = searchMap(MAP, 'записан') ?? []
    expect(rows.map((row) => row.key)).toEqual(['link-1>Т1'])
    expect(text(rows[0]?.name ?? [])).toBe('Выбор врача → Есть полис?')
    expect(keys('выбор')).toEqual(['point-1'])
  })

  it('зоны — после линий: имя — вид зоны, поля — что неясно и дорожки; строка ведёт к зоне', () => {
    const rows = searchMap(MAP, 'полис') ?? []
    expect(rows.map((row) => row.key)).toEqual(['point-1', 'trigger-Т1', 'zone-z1'])
    const zone = rows.at(-1)
    expect(zone).toMatchObject({ target: { kind: 'zone', id: 'z1' }, sign: 'zone' })
    expect(text(zone?.name ?? [])).toBe('Серая зона')
    expect(zone?.hits.map(({ label, parts }) => `${label}: ${text(parts)}`)).toEqual([
      'Что неясно: кто сверяет [полис]',
    ])

    expect(keys('пятно')).toEqual(['zone-z2'])
    expect(searchMap(MAP, 'белое пятно')?.[0]?.sign).toBe('blank')
    expect(keys('зона регистратура')).toEqual(['zone-z1'])
  })

  it('признак со словом «да» не ищется', () => {
    expect(keys('да')).toEqual([])
  })
})
