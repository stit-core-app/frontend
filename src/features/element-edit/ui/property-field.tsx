import type { MapElement, XpmNode } from '@/entities/xpm-map'
import { editDraft, TEXT_FIELD, type TextProperty } from '../lib/fields'
import { useMapEdit } from '../model/map-edit'
import { InlineField } from './inline-field'

interface PropertyFieldProps {
  element: Extract<MapElement, { node: XpmNode }>
  field: TextProperty
  label: string
  value: string
  // Поле открыли плашкой «Не заполнено»: курсор сразу в нём.
  focus?: boolean | undefined
  onLeave?: (() => void) | undefined
}

// Текстовое свойство узла полем: пустое значение снимает поле.
export function PropertyField({
  element,
  field,
  label,
  value,
  focus,
  onLeave,
}: PropertyFieldProps) {
  const edit = useMapEdit()
  if (!edit) return null
  return (
    <InlineField
      label={label}
      value={value}
      focus={focus}
      onLeave={onLeave}
      onCommit={(next) =>
        void edit.record(
          editDraft(edit.map, element.kind, element.node.id, TEXT_FIELD[field], next),
        )
      }
    />
  )
}
