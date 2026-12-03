import { createContext, type ReactNode, use, useEffect, useRef } from 'react'
import type { ChangeDraft, ChangeFailure, ChangeResult } from '@/entities/change'
import type { useMapChange } from '@/entities/xpm-map'

type MapChange = ReturnType<typeof useMapChange>

export interface MapEdit {
  // Адрес карты в адресах элементов правки.
  map: string
  // Черновик в папке на запись, и незаписанной правки нет: новые правки можно начинать.
  editable: boolean
  // Выбранный элемент держит неразобранная правка агента: менять его можно после её разбора.
  held: boolean
  record: (draft: ChangeDraft) => Promise<ChangeResult | null>
  // Отмена правки номер n — та же, что у островка и Ctrl+Z. Отменить можно только последнюю свою: после неё
  // записали другую — undo-unavailable.
  undo: (n: number) => Promise<ChangeFailure | null>
  // «Соединить» и «Перенести» у узла и «Изменить участок» у серой зоны: что выбрать, говорит строка режима окна карты.
  begin: (kind: MapPickKind, id: string) => void
}

export type MapPickKind = 'connect' | 'move' | 'span'

const MapEditContext = createContext<MapEdit | null>(null)

interface MapEditProviderProps {
  map: string
  editable: boolean
  held?: boolean
  // Запись правок окна карты — одна на холст и панель: отмена знает и правки из панели.
  change: MapChange
  begin: (kind: MapPickKind, id: string) => void
  children: ReactNode
}

export function MapEditProvider({
  map,
  editable,
  held = false,
  change,
  begin,
  children,
}: MapEditProviderProps) {
  // Отмену зовут позже — из уведомления: она сверяет номер последней правки на момент нажатия, а не показа.
  const latest = useRef(change)
  useEffect(() => {
    latest.current = change
  })
  const value: MapEdit = {
    map,
    editable,
    held,
    record: (draft) => latest.current.record(draft),
    undo: (n) =>
      latest.current.last === n ? latest.current.undo() : Promise.resolve('undo-unavailable'),
    begin,
  }
  return <MapEditContext value={value}>{children}</MapEditContext>
}

// Правка карты из окна карты; вне его — null: панель только читает.
export const useMapEdit = (): MapEdit | null => use(MapEditContext)
