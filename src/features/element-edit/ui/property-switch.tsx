import { useEffect, useRef } from 'react'
import type { MapElement, XpmNode } from '@/entities/xpm-map'
import { Switch } from '@/shared/ui/switch'
import { type SwitchProperty, switchDraft } from '../lib/fields'
import { useMapEdit } from '../model/map-edit'

interface PropertySwitchProps {
  element: Extract<MapElement, { node: XpmNode }>
  field: SwitchProperty
  label: string
  // Признак включили плашкой «Не заполнено»: фокус переходит на него.
  focus?: boolean | undefined
  // Выключенный признак уходит в «Не заполнено»: строки с ним больше нет.
  onOff?: (() => void) | undefined
}

// Включённый признак узла строкой свойств; выключенный — плашка «Включить», поэтому здесь он всегда включён.
export function PropertySwitch({ element, field, label, focus, onOff }: PropertySwitchProps) {
  const edit = useMapEdit()
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (focus) ref.current?.focus()
  }, [focus])
  if (!edit) return null
  return (
    <Switch
      ref={ref}
      label={label}
      checked
      onChange={() => {
        onOff?.()
        void edit.record(switchDraft(edit.map, element.kind, element.node.id, field, false))
      }}
    />
  )
}
