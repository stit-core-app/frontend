import type { MapElement } from '@/entities/xpm-map'
import { useMapEdit } from './map-edit'

// «Соединить» и «Перенести» у выбранного узла: выбор на карте ведёт окно карты. Узла нет или карту только читают — null.
export function usePickNode(element: MapElement | null) {
  const edit = useMapEdit()
  if (!edit?.editable || !element || !('node' in element)) return null
  const { begin } = edit
  const { id } = element.node
  return { connect: () => begin('connect', id), move: () => begin('move', id) }
}
