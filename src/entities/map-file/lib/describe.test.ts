import { t } from '@/shared/i18n'
import {
  aboutOf,
  firstView,
  folderPath,
  fullPath,
  looksAsMap,
  sizeOf,
  viewLabel,
  writerOf,
  writtenState,
  writtenTime,
  writtenWhen,
} from './describe'

describe('что за файл и кто его пишет', () => {
  it.each([
    ['map.yaml', 'Карта: дорожки, знаки, линии и описания'],
    ['map.md', 'Карта текстом, для чтения'],
    ['map.comments.yaml', 'Комментарии к карте'],
    ['map.changes.yaml', 'История правок карты'],
    ['map.marks.yaml', 'Метки «перепроверить»'],
    ['map.findings.yaml', 'Находки проверки и ответы на них'],
    ['prep.yaml', 'Приглашённые, ход встречи и вопросы'],
  ])('%s — «%s»', (name, about) => {
    const key = aboutOf(name)
    expect(key && t(key)).toBe(about)
  })

  it('у расшифровок и чужого имени подписи нет — и у имени из прототипа объекта тоже', () => {
    expect(aboutOf('transcripts.yaml')).toBeUndefined()
    expect(aboutOf('toString')).toBeUndefined()
  })

  it.each([
    [{ name: 'map.yaml', writer: 'app' }, 'Кабинет, после каждой правки'],
    [{ name: 'map.md', writer: 'app-build' }, 'Кабинет, вместе с картой'],
    [{ name: 'map.findings.yaml', writer: 'app' }, 'Кабинет, после проверки и ваших ответов'],
    [{ name: 'map.findings.yaml', writer: 'agent' }, 'Агент, вы можете изменить'],
    [{ name: 'prep.yaml', writer: 'agent' }, 'Агент, вы можете изменить'],
  ] as const)('%o — «%s»', (file, caption) => {
    expect(t(writerOf(file))).toBe(caption)
  })
})

describe('как показать файл', () => {
  it('картинка карты — у карты и её текста; у карты она первой, у текста — сам текст', () => {
    expect([looksAsMap('map.yaml'), looksAsMap('map.md'), looksAsMap('map.changes.yaml')]).toEqual([
      true,
      true,
      false,
    ])
    expect([firstView('map.yaml'), firstView('map.md'), firstView('prep.yaml')]).toEqual([
      'look',
      'file',
      'file',
    ])
  })

  it('вкладки: «Карта» и «Файл», у текста карты — «Текст»', () => {
    expect(viewLabel('map.yaml', 'look')).toBe('Карта')
    expect(viewLabel('map.md', 'look')).toBe('Карта')
    expect(viewLabel('map.yaml', 'file')).toBe('Файл')
    expect(viewLabel('map.md', 'file')).toBe('Текст')
  })
})

describe('когда записан', () => {
  const now = new Date(2026, 11, 2, 23, 59)

  it('время — часы и минуты по часам человека', () => {
    expect(writtenTime(new Date(2026, 11, 2, 9, 5).toISOString())).toBe('09:05')
    expect(writtenTime('не время')).toBeUndefined()
  })

  it('сегодня — словом, раньше — день и месяц', () => {
    expect(writtenWhen(new Date(2026, 11, 2, 10, 42).toISOString(), now)).toBe('сегодня, 10:42')
    expect(writtenWhen(new Date(2026, 11, 1, 23, 59).toISOString(), now)).toBe('1 декабря, 23:59')
    expect(writtenWhen(new Date(2026, 10, 30, 18, 40).toISOString(), now)).toBe('30 ноября, 18:40')
    expect(writtenWhen(new Date(2026, 10, 2, 9, 0).toISOString(), now)).toBe('2 ноября, 09:00')
    expect(writtenWhen('не время', now)).toBeUndefined()
  })
})

describe('как записан файл', () => {
  const now = new Date(2026, 11, 2, 23, 59)
  const at = new Date(2026, 11, 2, 10, 42).toISOString()

  it.each([
    ['written', at, 'сегодня, 10:42'],
    ['written', null, '—'],
    ['written', 'не время', '—'],
    ['behind', at, 'Ждёт записи'],
    ['changed', at, 'Изменён в обход кабинета'],
    ['missing', null, 'Файла нет'],
    ['outside', at, 'Кабинет не пишет'],
    ['unchecked', at, 'Не сверяется'],
    ['unreadable', null, '—'],
  ])('%s, время %s — «%s»', (state, modified_at, text) => {
    expect(writtenState({ state, modified_at }, now)).toBe(text)
  })

  it('размер: меньше 1 КБ — байты целым, меньше 1 МБ — КБ, дальше МБ с одним знаком после запятой', () => {
    expect(sizeOf(0)).toBe('0 Б')
    expect(sizeOf(1023)).toBe('1023 Б')
    expect(sizeOf(1024)).toBe('1,0 КБ')
    expect(sizeOf(1536)).toBe('1,5 КБ')
    expect(sizeOf(1024 * 1024 - 52)).toBe('1\u00a0023,9 КБ')
    expect(sizeOf(1024 * 1024)).toBe('1,0 МБ')
    expect(sizeOf(4.25 * 1024 * 1024)).toBe('4,3 МБ')
  })
})

describe('пути', () => {
  it('полный путь — от корня стратегии на диске; корня нет — путь от корня стратегии', () => {
    expect(fullPath('/home/user/strategy', 'docs/xpm/a/map.yaml')).toBe(
      '/home/user/strategy/docs/xpm/a/map.yaml',
    )
    expect(fullPath('/home/user/strategy//', 'docs/xpm/a/map.yaml')).toBe(
      '/home/user/strategy/docs/xpm/a/map.yaml',
    )
    expect(fullPath(undefined, 'docs/xpm/a/map.yaml')).toBe('docs/xpm/a/map.yaml')
  })

  it('путь папки — по её файлам; у пустой папки пути нет', () => {
    const file = {
      name: 'map.yaml',
      path: 'docs/xpm/a/map.yaml',
      role: 'map',
      writer: 'app',
      exists: false,
      size: null,
      modified_at: null,
      state: 'missing',
    } as const
    expect(folderPath({ id: 'map', files: [file] })).toBe('docs/xpm/a/')
    expect(folderPath({ id: 'prep', files: [] })).toBeUndefined()
  })
})
