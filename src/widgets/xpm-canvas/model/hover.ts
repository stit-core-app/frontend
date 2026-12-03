import { createStore, type StoreApi } from 'zustand/vanilla'
import type { MapLayout } from '../lib/layout'
import { lineId } from './selection'

// Что подсвечено путями: линия или знак под указателем или в фокусе с клавиатуры.
export interface Hot {
  kind: 'line' | 'node'
  id: string
}

// Линии, которые подсвечивает наведение: сама линия или все линии знака.
export function hotLines(layout: MapLayout, hot: Hot | null): Set<string> {
  if (!hot) return new Set()
  if (hot.kind === 'line') return new Set([hot.id])
  return new Set(
    layout.lines
      .filter(({ wire }) => wire.from === hot.id || wire.to === hot.id)
      .map(({ wire }) => lineId(wire)),
  )
}

// Концы линии под указателем — у них рамка наведения; у знака под указателем рамка своя.
export function hotEnds(layout: MapLayout, hot: Hot | null): Set<string> {
  if (hot?.kind === 'node') return new Set([hot.id])
  const line = hot && layout.lines.find(({ wire }) => lineId(wire) === hot.id)
  return new Set(line ? [line.wire.from, line.wire.to] : [])
}

interface Inputs {
  layout: MapLayout
  pointer: Hot | null
  keyboard: Hot | null
  // Линия, которую подсвечивает строка панели.
  lit: string | null
}

// Наведение листа карты — вне состояния React: его смена перерисовывает пути и знаки, у которых сменилась рамка, а не
// весь лист. Пути подсвечивает указатель, без него — знак в фокусе с клавиатуры, а без них — строка линии в панели.
export interface Hover extends Inputs {
  hot: Hot | null
  ends: ReadonlySet<string>
}

export type HoverStore = StoreApi<Hover>

export const createHover = (layout: MapLayout): HoverStore =>
  createStore<Hover>()(() => ({
    layout,
    pointer: null,
    keyboard: null,
    lit: null,
    hot: null,
    ends: new Set(),
  }))

export function setHover(store: HoverStore, patch: Partial<Inputs>) {
  const next = { ...store.getState(), ...patch }
  const hot =
    next.pointer ??
    next.keyboard ??
    (next.lit === null ? null : { kind: 'line' as const, id: next.lit })
  store.setState({ ...next, hot, ends: hotEnds(next.layout, hot) })
}
