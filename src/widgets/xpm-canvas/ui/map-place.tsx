import {
  type MouseEvent,
  type PointerEvent,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import type { XpmNode } from '@/entities/xpm-map'
import type { NewKind } from '@/features/xpm-add-element'
import { type TextKey, t } from '@/shared/i18n'
import { Field } from '@/shared/ui/field'
import { TextInput } from '@/shared/ui/text-input'
import { need } from '../lib/access'
import { half, UNIT } from '../lib/geometry'
import type { MapLayout } from '../lib/layout'
import { type Cell, cellAt, cellStep } from '../lib/place'
import { Sign } from './sign'
import { useWindowCover } from './window-cover'
import './map-place.css'

interface PlaceLayerProps {
  cells: readonly Cell[]
  layout: MapLayout
  cell: Cell | null
  // Место выбрано стрелками: рамка фокуса, а не наведения.
  byKey: boolean
  // Что сделать в режиме — строка режима, она же имя кнопки для чтеца.
  label: string
  onCell: (cell: Cell, byKey: boolean) => void
  onPick: (cell: Cell) => void
  onCancel: () => void
}

// Выбор места: невидимая кнопка во весь лист ловит указатель, нажатие и стрелки; рамка показывает место, которое
// выйдет. Сначала место — у середины видимой части окна.
export function PlaceLayer({
  cells,
  layout,
  cell,
  byKey,
  label,
  onCell,
  onPick,
  onCancel,
}: PlaceLayerProps) {
  const button = useRef<HTMLButtonElement>(null)
  const ghost = useRef<HTMLSpanElement>(null)
  // Середина окна — у того, что видно левее панели справа.
  const cover = useWindowCover()
  // Лист под кнопкой — в масштабе окна: место ищется в d раскладки.
  const at = (sheet: DOMRect, clientX: number, clientY: number) =>
    sheet.width > 0 && sheet.height > 0
      ? cellAt(
          cells,
          layout,
          ((clientX - sheet.left) / sheet.width) * layout.width,
          ((clientY - sheet.top) / sheet.height) * layout.height,
        )
      : cellAt(cells, layout, layout.width / 2, layout.height / 2)
  const under = (event: PointerEvent<HTMLElement> | MouseEvent<HTMLElement>) =>
    at(event.currentTarget.getBoundingClientRect(), event.clientX, event.clientY)

  const start = useEffectEvent(() => {
    const own = need(button.current)
    own.focus({ preventScroll: true })
    const sheet = own.getBoundingClientRect()
    const view = own.closest('.xpm-window')?.getBoundingClientRect() ?? sheet
    const first = at(sheet, view.left + (view.width - cover) / 2, view.top + view.height / 2)
    if (first) onCell(first, byKey)
  })
  useLayoutEffect(() => start(), [])

  // Место, выбранное стрелками, окно держит на виду.
  useLayoutEffect(() => {
    if (byKey && cell) ghost.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [byKey, cell])

  return (
    <>
      {cell && (
        <span
          ref={ghost}
          aria-hidden="true"
          className="xpm-cell"
          data-key={byKey ? '' : undefined}
          style={{ left: (cell.x - 0.5) * UNIT, top: (cell.y - 0.5) * UNIT }}
        />
      )}
      <button
        ref={button}
        type="button"
        aria-label={label}
        className="xpm-place"
        onPointerMove={(event) => {
          if (event.pointerType === 'touch') return
          const next = under(event)
          if (next && (byKey || next.lane !== cell?.lane || next.column !== cell.column)) {
            onCell(next, false)
          }
        }}
        onClick={(event) => {
          const next = event.detail === 0 ? cell : under(event)
          if (next) onPick(next)
        }}
        // Клавиши окно карты слушает само, и Esc у него снимает выбор: здесь он выходит из режима. Перехват идёт раньше
        // окна; стрелки с Shift двигают карту и в режиме.
        onKeyDownCapture={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            event.preventDefault()
            onCancel()
            return
          }
          if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || !cell) return
          const next = cellStep(cells, layout, cell, event.key)
          if (!next) return
          event.preventDefault()
          onCell(next, true)
        }}
      />
    </>
  )
}

const WORDS: Record<NewKind, { label: TextKey; error: TextKey }> = {
  point: {
    label: 'karta.pravka-karty.point-name.label',
    error: 'karta.pravka-karty.point-name.error',
  },
  trigger: {
    label: 'karta.pravka-karty.trigger-question.label',
    error: 'karta.pravka-karty.trigger-question.error',
  },
  event: {
    label: 'karta.pravka-karty.event-name.label',
    error: 'karta.pravka-karty.event-name.error',
  },
}

interface NewNodeFieldProps {
  kind: NewKind
  cell: Cell
  // blur — ушли из поля: запись без переноса фокуса.
  onSave: (name: string, blur: boolean) => void
  onDrop: (blur: boolean) => void
}

// Новый элемент на выбранном месте: знак его вида и поле имени. Enter записывает, Esc убирает новый знак; уход из
// поля записывает заполненное, а пустое убирает. Ушли в другое окно — поле ждёт.
export function NewNodeField({ kind, cell, onSave, onDrop }: NewNodeFieldProps) {
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  // Поле закрывается один раз: после Enter или Esc оно уходит со страницы, и потеря фокуса его уже не пишет.
  const closed = useRef(false)
  const close = (then: () => void) => {
    if (closed.current) return
    closed.current = true
    then()
  }
  const [name, setName] = useState('')
  const [error, setError] = useState(false)
  useLayoutEffect(() => {
    input.current?.focus({ preventScroll: true })
    box.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [])
  const sign = { id: '', type: kind, lane: cell.lane, name } satisfies XpmNode
  const side = half(sign)
  const words = WORDS[kind]
  const text = name.trim()
  return (
    <div
      ref={box}
      className="xpm-new"
      style={{ left: (cell.x - side) * UNIT, top: (cell.y - side) * UNIT }}
      // Нажатие в поле — не нажатие по пустому месту карты: выбор оно не снимает.
      onClickCapture={(event) => event.stopPropagation()}
    >
      <Sign node={sign} />
      <div className="xpm-new-card">
        <Field label={t(words.label)} error={error ? t(words.error) : undefined}>
          {(control) => (
            <TextInput
              {...control}
              ref={input}
              autoComplete="off"
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                setError(false)
              }}
              // Клавиши поля — его: окно карты их не получает («+» — буква, а не масштаб).
              onKeyDownCapture={(event) => {
                event.stopPropagation()
                if (event.key === 'Enter') {
                  event.preventDefault()
                  if (text) close(() => onSave(text, false))
                  else setError(true)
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
      </div>
    </div>
  )
}
