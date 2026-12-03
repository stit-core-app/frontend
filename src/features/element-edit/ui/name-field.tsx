import type { MapElement } from '@/entities/xpm-map'
import { t } from '@/shared/i18n'
import { editDraft, NAME_FIELD } from '../lib/fields'
import { useMapEdit } from '../model/map-edit'
import { InlineField } from './inline-field'

// Имя элемента полем в шапке панели: пустым его не записать.
export function NameField({ element }: { element: Exclude<MapElement, { kind: 'link' }> }) {
  const edit = useMapEdit()
  if (!edit) return null
  const { kind } = element
  const own = element.kind === 'lane' ? element.lane : element.node
  return (
    <InlineField
      size="section"
      label={t(NAME_FIELD[kind].label)}
      required={t(NAME_FIELD[kind].error)}
      value={own.name}
      onCommit={(next) => void edit.record(editDraft(edit.map, kind, own.id, 'name', next))}
    />
  )
}
