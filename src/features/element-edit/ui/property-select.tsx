import { useEffect, useRef } from 'react'
import type { MapElement, XpmNode } from '@/entities/xpm-map'
import { Select } from '@/shared/ui/select'
import { type ChoiceOption, type ChoiceProperty, choiceDraft } from '../lib/fields'
import { useMapEdit } from '../model/map-edit'

interface PropertySelectProps {
  element: Extract<MapElement, { node: XpmNode }>
  field: ChoiceProperty
  label: string
  options: readonly ChoiceOption[]
  // Значение поля карты; пустое — «Не указано».
  value: string
  // Поле открыли плашкой «Не заполнено»: фокус в нём и список сразу раскрыт.
  open?: boolean | undefined
  // Строка встала на новое место: фокус переходит в поле.
  focus?: boolean | undefined
  onPick: (value: string) => void
  onLeave: () => void
}

// Свойство выбором: выбранный пункт пишется сразу, тот же — не пишется.
export function PropertySelect({
  element,
  field,
  label,
  options,
  value,
  open,
  focus,
  onPick,
  onLeave,
}: PropertySelectProps) {
  const edit = useMapEdit()
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open && !focus) return
    ref.current?.focus()
    if (open) ref.current?.click()
  }, [open, focus])
  if (!edit) return null
  return (
    <Select
      ref={ref}
      aria-label={label}
      label={label}
      options={options}
      value={value}
      // Значения нет среди пунктов — например, точки вехи на карте больше нет: поле показывает его как есть.
      placeholder={value}
      onBlur={onLeave}
      onChange={(next) => {
        if (next === value) return
        onPick(next)
        void edit.record(choiceDraft(edit.map, element.kind, element.node.id, field, next))
      }}
    />
  )
}
