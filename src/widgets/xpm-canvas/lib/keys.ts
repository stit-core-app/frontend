import { escapesBefore } from '@/shared/lib'
import type { MapLayout } from './layout'

type Place = MapLayout['nodes'][number]

const ACROSS: Readonly<Record<string, 1 | -1>> = { ArrowUp: -1, ArrowDown: 1 }

const byPlace = (a: Place, b: Place) => a.x - b.x || a.y - b.y

// Строки знаков для клавиатуры: ряд вех над дорожками, затем дорожки сверху вниз. В строке знаки идут слева направо,
// в одном столбце — сверху вниз.
function rowsOf({ lanes, nodes }: MapLayout): Place[][] {
  const strip = nodes.filter(({ strip }) => strip !== null)
  const own = lanes.map(({ id }) =>
    nodes.filter(({ node, strip }) => strip === null && node.lane === id),
  )
  return [strip, ...own].map((row) => row.toSorted(byPlace))
}

// Первая остановка Tab на карте: первый знак первой дорожки, где знаки есть, а без них — ряда вех.
export function firstSign(layout: MapLayout): string | null {
  const [strip = [], ...lanes] = rowsOf(layout)
  return [...lanes, strip].find((row) => row.length > 0)?.[0]?.node.id ?? null
}

// Куда клавиша ведёт фокус со знака: ← → — соседний знак той же дорожки, Home и End — её первый и последний знак,
// ↑ ↓ — ближайший по горизонтали знак соседней дорожки, где знаки есть. null — дальше знаков нет; undefined — клавиша
// не двигает фокус.
export function signStep(layout: MapLayout, from: string, key: string): string | null | undefined {
  const rows = rowsOf(layout)
  const at = rows.findIndex((row) => row.some(({ node }) => node.id === from))
  const row = rows[at] ?? []
  const index = row.findIndex(({ node }) => node.id === from)
  const here = row[index]
  if (!here) return undefined
  const across = ACROSS[key]
  let next: Place | undefined
  if (key === 'ArrowLeft') next = row[index - 1]
  else if (key === 'ArrowRight') next = row[index + 1]
  else if (key === 'Home') next = row[0]
  else if (key === 'End') next = row.at(-1)
  else if (across === undefined) return undefined
  else {
    const others = across > 0 ? rows.slice(at + 1) : rows.slice(0, at).toReversed()
    const target = others.find((other) => other.length > 0) ?? []
    const far = ({ x, y }: Place) => [Math.abs(x - here.x), Math.abs(y - here.y)] as const
    next = target.toSorted((a, b) => far(a)[0] - far(b)[0] || far(a)[1] - far(b)[1])[0]
  }
  return next ? next.node.id : null
}

const FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

// Ctrl+Q и Alt+Q — «Подробности», как кнопка на островке. Клавиша — по месту, в любой раскладке; Alt+Q — для Firefox на
// Linux, где Ctrl+Q закрывает браузер. В поле ввода, в открытом меню и в режиме правки клавиша не наша.
export function isDetailsKey(event: KeyboardEvent, scope: Element): boolean {
  const { target } = event
  if (event.code !== 'KeyQ' || event.shiftKey || event.metaKey || event.ctrlKey === event.altKey) {
    return false
  }
  if (event.defaultPrevented || !(target instanceof Element)) return false
  if (target instanceof HTMLElement && (FIELDS.has(target.tagName) || target.isContentEditable)) {
    return false
  }
  const menu = [...scope.querySelectorAll('[role]')].some(
    (element) => element.getAttribute('role') === 'menu',
  )
  return !menu && !escapesBefore('field')
}

// Меню знака с клавиатуры: Shift+F10 и клавиша меню, как правая кнопка мыши.
export const isMenuKey = (event: {
  key: string
  shiftKey: boolean
  ctrlKey: boolean
  altKey: boolean
  metaKey: boolean
}) =>
  !event.ctrlKey &&
  !event.altKey &&
  !event.metaKey &&
  (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey))
// «/» — поиск по карте, только пока фокус в окне карты: на листе, знаке, линии. В русской раскладке та же клавиша —
// точка. В поле, в открытом меню и в режиме клавиша не наша.
export function isSearchKey(event: KeyboardEvent): boolean {
  const { target } = event
  if (event.code !== 'Slash' || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) {
    return false
  }
  if (event.repeat || event.defaultPrevented || !(target instanceof HTMLElement)) return false
  if (FIELDS.has(target.tagName) || target.isContentEditable) return false
  return target.closest('.xpm-window') !== null && !escapesBefore('panel')
}
