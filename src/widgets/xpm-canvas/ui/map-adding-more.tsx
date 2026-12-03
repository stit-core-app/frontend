import { type ReactNode, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import type { XpmNode } from '@/entities/xpm-map'
import { type TextKey, t } from '@/shared/i18n'
import { useEscape } from '@/shared/lib'
import { Field } from '@/shared/ui/field'
import { Listbox } from '@/shared/ui/listbox'
import { TextInput } from '@/shared/ui/text-input'
import { need } from '../lib/access'
import { pointsOf } from '../lib/add-rules'
import { GAP, half, UNIT } from '../lib/geometry'
import type { MapLayout } from '../lib/layout'
import type { Cell } from '../lib/place'
import { PlaceLayer } from './map-place'
import './map-adding-more.css'

type Place = MapLayout['nodes'][number]

// Поле у знака — справа от него, на уровне его верха; поле этапа — над столбцом узла, там, где подпись этапа.
export const besideSign = ({ node, x, y }: Place) => ({
  left: (x + half(node)) * UNIT + GAP * UNIT,
  top: (y - half(node)) * UNIT,
})

export const overColumn = ({ node, x }: Place) => ({ left: (x - half(node) - GAP) * UNIT, top: 0 })

// Карточка поля на карте: нажатие в ней — не нажатие по пустому месту, выбор оно не снимает; при появлении она на
// виду.
function Card({ at, children }: { at: { left: number; top: number }; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    box.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [])
  return (
    <div
      ref={box}
      className="xpm-new"
      style={at}
      onClickCapture={(event) => event.stopPropagation()}
    >
      <div className="xpm-new-card">{children}</div>
    </div>
  )
}

interface TextCardProps {
  at: { left: number; top: number }
  label: TextKey
  error: TextKey
  // blur — ушли из поля: запись без переноса фокуса.
  onSave: (text: string, blur: boolean) => void
  onDrop: (blur: boolean) => void
}

// Поле текста — барьер, имя этапа. Enter записывает, пустое — ошибка; Esc убирает поле; уход из поля записывает
// заполненное, а пустое убирает. Ушли в другое окно — поле ждёт.
export function TextCard({ at, label, error, onSave, onDrop }: TextCardProps) {
  const input = useRef<HTMLInputElement>(null)
  // Поле закрывается один раз: после Enter или Esc оно уходит со страницы, и потеря фокуса его уже не пишет.
  const closed = useRef(false)
  const close = (then: () => void) => {
    if (closed.current) return
    closed.current = true
    then()
  }
  const [value, setValue] = useState('')
  const [wrong, setWrong] = useState(false)
  useLayoutEffect(() => {
    input.current?.focus({ preventScroll: true })
  }, [])
  const text = value.trim()
  return (
    <Card at={at}>
      <Field label={t(label)} error={wrong ? t(error) : undefined}>
        {(control) => (
          <TextInput
            {...control}
            ref={input}
            autoComplete="off"
            value={value}
            onChange={(event) => {
              setValue(event.target.value)
              setWrong(false)
            }}
            // Клавиши поля — его: окно карты их не получает («+» — буква, а не масштаб).
            onKeyDownCapture={(event) => {
              event.stopPropagation()
              if (event.key === 'Enter') {
                event.preventDefault()
                if (text) close(() => onSave(text, false))
                else setWrong(true)
              } else if (event.key === 'Escape') {
                event.preventDefault()
                close(() => onDrop(false))
              }
            }}
            onBlur={() => {
              if (document.hasFocus()) close(() => (text ? onSave(text, true) : onDrop(true)))
            }}
          />
        )}
      </Field>
    </Card>
  )
}

interface EventCardProps {
  at: { left: number; top: number }
  events: readonly XpmNode[]
  onSave: (event: string) => void
  onDrop: (blur: boolean) => void
}

// Событие внутри коридора — из других событий карты: выбор записывает коридор. Других событий нет — об этом строка.
// Esc убирает карточку шагом поля — раньше, чем окно карты сняло бы выбор события; уход фокуса из карточки тоже её
// убирает, а ушли в другое окно — карточка ждёт.
export function EventCard({ at, events, onSave, onDrop }: EventCardProps) {
  const box = useRef<HTMLFieldSetElement>(null)
  const closed = useRef(false)
  const close = (then: () => void) => {
    if (closed.current) return
    closed.current = true
    then()
  }
  useEscape('field', () => close(() => onDrop(false)))
  const onLeave = useEffectEvent((event: FocusEvent) => {
    const next = event.relatedTarget
    if (next instanceof Node && need(box.current).contains(next)) return
    if (document.hasFocus()) close(() => onDrop(true))
  })
  useLayoutEffect(() => {
    const own = need(box.current)
    const first = [...own.querySelectorAll<HTMLElement>('[role=option]')].find(
      ({ tabIndex }) => tabIndex === 0,
    )
    ;(first ?? own).focus({ preventScroll: true })
    const off = new AbortController()
    own.addEventListener('focusout', (event) => onLeave(event), { signal: off.signal })
    return () => off.abort()
  }, [])
  const label = t('karta.pravka-karty.corridor-event.label')
  return (
    <Card at={at}>
      <fieldset
        ref={box}
        tabIndex={-1}
        className="flex flex-col gap-1 w-field max-w-full m-0 p-0 border-0 outline-none"
      >
        <legend className="p-0 mb-1 text-caption text-secondary">{label}</legend>
        {events.length > 0 ? (
          <Listbox
            label={label}
            options={events.map(({ id, name }) => ({ value: id, label: name }))}
            value={[]}
            onChange={(chosen) => close(() => onSave(need(chosen[0])))}
          />
        ) : (
          <span className="text-caption text-primary">
            {t('karta.pravka-karty.corridor-event.empty')}
          </span>
        )}
      </fieldset>
    </Card>
  )
}

interface ZonePickProps {
  layout: MapLayout
  // Первая точка участка: её место отмечено, второе нажатие по ней снимает выбор.
  first: string | null
  cell: Cell | null
  byKey: boolean
  label: string
  cover: number
  onCell: (cell: Cell, byKey: boolean) => void
  onPick: (point: string) => void
  onCancel: () => void
}

// Участок серой зоны выбирают по точкам карты: мышью и стрелками с Enter, как место нового узла.
export function ZonePick({ layout, first, onPick, ...pick }: ZonePickProps) {
  const points = pointsOf(layout).toSorted((a, b) => a.x - b.x)
  const cells = points.map(({ node, x, y }) => ({ lane: node.lane, column: x, x, y }))
  const marked = points.find(({ node }) => node.id === first)
  return (
    <>
      {marked && (
        <span
          aria-hidden="true"
          className="xpm-cell"
          data-first=""
          style={{ left: (marked.x - 0.5) * UNIT, top: (marked.y - 0.5) * UNIT }}
        />
      )}
      <PlaceLayer
        {...pick}
        cells={cells}
        layout={layout}
        onPick={(cell) =>
          onPick(need(points.find(({ x, y }) => x === cell.x && y === cell.y)).node.id)
        }
      />
    </>
  )
}
