import { type TextKey, t } from '@/shared/i18n'
import type { MapFile, MapFileGroup } from '../model/schema'

// Что за файл — по имени: набор файлов папки карты закрыт. У расшифровок подписи нет.
const ABOUT = new Map<string, TextKey>([
  ['map.yaml', 'fajly.provodnik-karty.about-map.caption'],
  ['map.md', 'fajly.provodnik-karty.about-text.caption'],
  ['map.comments.yaml', 'fajly.provodnik-karty.about-comments.caption'],
  ['map.changes.yaml', 'fajly.provodnik-karty.about-changes.caption'],
  ['map.marks.yaml', 'fajly.provodnik-karty.about-marks.caption'],
  ['map.findings.yaml', 'fajly.provodnik-karty.about-findings.caption'],
  ['prep.yaml', 'fajly.provodnik-karty.about-prep.caption'],
])

export const aboutOf = (name: string): TextKey | undefined => ABOUT.get(name)

const WRITER = {
  app: 'fajly.provodnik-karty.by-cabinet.caption',
  'app-build': 'fajly.provodnik-karty.by-build.caption',
  findings: 'fajly.provodnik-karty.by-findings.caption',
  agent: 'fajly.provodnik-karty.by-agent.caption',
} as const satisfies Record<MapFile['writer'], TextKey>

export const writerOf = ({ writer }: Pick<MapFile, 'writer'>): TextKey => WRITER[writer]

export const FOLDER_LABEL = {
  map: 'fajly.provodnik-karty.folder-map.label',
  prep: 'fajly.podgotovki-karty.preps.section-title',
} as const satisfies Record<MapFileGroup['id'], TextKey>

// Пустая папка карты — «здесь пока нет файлов»; подготовок нет — их собирает агент.
export const FOLDER_EMPTY = {
  map: 'fajly.provodnik-karty.folder-empty.empty',
  prep: 'fajly.fajly-karty.no-prep.empty',
} as const satisfies Record<MapFileGroup['id'], TextKey>

// Как показать файл: картинкой карты (look) или им самим (file). Картинка есть у карты и у её текста; у карты она
// первой, у текста первым — сам текст.
export type FileView = 'look' | 'file'

export const looksAsMap = (name: string): boolean => name === 'map.yaml' || name === 'map.md'

export const firstView = (name: string): FileView => (name === 'map.yaml' ? 'look' : 'file')

export const viewLabel = (name: string, view: FileView): string =>
  view === 'look'
    ? t('fajly.provodnik-karty.view-look.tab', { file: 'map' })
    : t('fajly.provodnik-karty.view-file.tab', { file: name === 'map.md' ? 'text' : 'file' })

const TIME = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' })
const DAY = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' })

// Время — по часам человека: сервер отдаёт RFC 3339 с поясом.
export function writtenTime(at: string): string | undefined {
  const date = new Date(at)
  return Number.isNaN(date.getTime()) ? undefined : TIME.format(date)
}

// Когда записан файл: сегодня — словом, раньше — день и месяц.
export function writtenWhen(at: string, now: Date): string | undefined {
  const date = new Date(at)
  if (Number.isNaN(date.getTime())) return undefined
  return t('fajly.provodnik-karty.written-when.caption', {
    day: date.toDateString() === now.toDateString() ? 'today' : 'other',
    date: DAY.format(date),
    time: TIME.format(date),
  })
}

// Как записан файл: записан — когда, иначе — что с ним словами; незнакомое состояние и запись без времени — прочерк.
export function writtenState(
  { state, modified_at }: Pick<MapFile, 'state' | 'modified_at'>,
  now: Date,
): string {
  const when = modified_at === null ? undefined : writtenWhen(modified_at, now)
  return t('fajly.provodnik-karty.file-state.status', {
    state: state === 'written' && when === undefined ? 'unknown' : state,
    when,
  })
}

const MB = 1024 * 1024
const ONE_DECIMAL = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

// Размер: меньше 1 КБ — байты целым, меньше 1 МБ — КБ, дальше МБ; у КБ и МБ один знак после запятой. Файл не
// прочитан — размера нет, прочерк.
export function sizeOf(bytes: number | null): string {
  if (bytes === null) return t('fajly.provodnik-karty.size.caption', { unit: 'none', size: '' })
  if (bytes < 1024)
    return t('fajly.provodnik-karty.size.caption', { unit: 'b', size: String(bytes) })
  const [unit, base] = bytes < MB ? ['kb', 1024] : ['mb', MB]
  return t('fajly.provodnik-karty.size.caption', { unit, size: ONE_DECIMAL.format(bytes / base) })
}

// В буфер обмена — полный путь на диске; корня нет (встроенный проект) — путь от корня стратегии.
export const fullPath = (root: string | undefined, path: string): string =>
  root === undefined ? path : `${root.replace(/\/+$/, '')}/${path}`

// Папка — по пути своих файлов: у пустой папки пути нет.
export function folderPath(group: MapFileGroup): string | undefined {
  const [first] = group.files
  return first?.path.slice(0, first.path.lastIndexOf('/') + 1)
}
