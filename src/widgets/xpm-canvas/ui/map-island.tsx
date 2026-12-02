import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
} from 'react'
import { cn } from '@/shared/lib'
import { Counter } from '@/shared/ui/badge'
import { say } from '../config/texts'
import { need } from '../lib/access'
import { type Held, islandCover, roveTo } from '../lib/island'
import { ZOOM_MAX, ZOOM_MIN, zoomPercent } from '../lib/zoom'

// Кнопка сведений карты, которую даёт страница: каждая открывает свой вид панели справа.
export interface IslandTool {
  key: string
  // Подсказка, она же имя для чтеца; число — и в ней: «Открытые комментарии: 3».
  label: string
  // Пути значка 24 × 24 со штрихом 2: рамку svg даёт островок.
  icon: ReactNode
  count?: number
  expanded?: boolean
  controls?: string
  onClick: () => void
}

// Строка режима над островком: словами — что сделать дальше; «Отмена» выходит из режима, как Esc.
export interface IslandMode {
  text: string
  onCancel: () => void
}

interface MapIslandProps {
  zoom: number
  // Сколько пикселей справа закрывает панель: островок стоит посередине того, что левее.
  cover: number
  info?: readonly IslandTool[] | undefined
  mode?: IslandMode | null | undefined
  onStep: (direction: 1 | -1) => void
  onWhole: () => void
}

const SHEET = 'bg-raised border border-strong rounded-sheet shadow-overlay pointer-events-auto'
const SHIFT =
  '[transition:translate_var(--motion-transition-panelEnter)] motion-reduce:transition-none'
const INSIDE =
  'focus-visible:outline-[length:calc(var(--border-width-focus)+var(--border-width-default))] focus-visible:outline-offset-[calc(0px-var(--border-width-focus)-var(--border-width-default))]'
const ON =
  'bg-control-active shadow-[inset_0_0_0_var(--border-width-default)_var(--color-border-emphasis)]'

// Островок — лист с кнопками карты над полотном. Одна остановка Tab, по кнопкам ведут стрелки, Home и End.
export function MapIsland({
  zoom,
  cover,
  info = [],
  mode = null,
  onStep,
  onWhole,
}: MapIslandProps) {
  const dock = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const [held, setHeld] = useState<Held | null>(null)
  const [current, setCurrent] = useState(0)
  const modeId = useId()
  const shown = islandCover(cover, held)
  const place = { translate: `${-shown / 2}px 0` }
  const scale = zoomPercent(zoom)

  const tools: ToolProps[] = [
    ...info.map(({ key, label, icon, count = 0, expanded, controls, onClick }) => ({
      id: key,
      label,
      icon,
      count,
      expanded,
      controls,
      onClick,
    })),
    {
      id: 'zoom-out',
      label: say('karta.dvizhenie-po-karte.zoom-out.tooltip'),
      limit:
        zoom <= ZOOM_MIN ? say('karta.dvizhenie-po-karte.zoom-out-limit.tooltip', { scale }) : '',
      icon: <path d="M5 12h14" />,
      onClick: () => onStep(-1),
    },
    {
      id: 'zoom-in',
      label: say('karta.dvizhenie-po-karte.zoom-in.tooltip'),
      limit:
        zoom >= ZOOM_MAX ? say('karta.dvizhenie-po-karte.zoom-in-limit.tooltip', { scale }) : '',
      icon: <path d="M12 5v14M5 12h14" />,
      onClick: () => onStep(1),
    },
    {
      id: 'whole',
      label: say('karta.dvizhenie-po-karte.whole-map.action'),
      icon: (
        <>
          <path d="M4 8v-2a2 2 0 0 1 2 -2h2" />
          <path d="M4 16v2a2 2 0 0 0 2 2h2" />
          <path d="M16 4h2a2 2 0 0 1 2 2v2" />
          <path d="M16 20h2a2 2 0 0 0 2 -2v-2" />
        </>
      ),
      onClick: onWhole,
    },
  ]
  const active = Math.min(current, tools.length - 1)
  const rove = (event: KeyboardEvent<HTMLButtonElement>) => {
    const next = roveTo(event.key, active, tools.length)
    if (next === null) return
    event.preventDefault()
    need(bar.current).querySelectorAll<HTMLButtonElement>('[data-tool]')[next]?.focus()
  }
  const tool = (props: ToolProps, index: number) => (
    <Tool
      key={props.id}
      {...props}
      stop={index === active}
      onFocus={() => setCurrent(index)}
      onKeyDown={rove}
    />
  )

  const hold = useEffectEvent(() => {
    const right = need(dock.current).getBoundingClientRect().right
    setHeld({ cover: shown, room: right - need(bar.current).getBoundingClientRect().right })
  })

  // Наведение слушает сам островок: у листа без своей роли нет обработчиков React.
  useEffect(() => {
    const sheet = need(bar.current)
    const enter = () => hold()
    const leave = () => setHeld(null)
    sheet.addEventListener('pointerenter', enter)
    sheet.addEventListener('pointerleave', leave)
    return () => {
      sheet.removeEventListener('pointerenter', enter)
      sheet.removeEventListener('pointerleave', leave)
    }
  }, [])

  return (
    <div
      ref={dock}
      className="absolute inset-x-0 bottom-4 flex flex-col items-center gap-2 pointer-events-none"
    >
      <div
        style={place}
        className={cn(
          SHIFT,
          mode ? cn(SHEET, 'flex items-center gap-3 py-1 pl-4 pr-1') : 'sr-only',
        )}
      >
        <span id={modeId} role="status" className="text-body text-primary">
          {mode?.text}
        </span>
        {mode && (
          <button
            type="button"
            aria-describedby={modeId}
            onClick={mode.onCancel}
            className={cn(
              'h-control px-3 border-0 rounded-control bg-transparent text-body text-primary cursor-pointer hover:bg-control-hover active:bg-control-active active:transition-none',
              INSIDE,
            )}
          >
            {say('karta.pravka-karty.mode-cancel.action')}
          </button>
        )}
      </div>
      <div
        ref={bar}
        role="toolbar"
        aria-label={say('karta.holst.tools.aria')}
        style={place}
        className={cn(SHIFT, SHEET, 'flex items-center p-1 whitespace-nowrap')}
      >
        {info.length > 0 && (
          <>
            <fieldset className="flex items-center gap-0.5 min-w-0">
              {tools.slice(0, info.length).map(tool)}
            </fieldset>
            <span aria-hidden="true" className="self-stretch w-px m-1 bg-divider" />
          </>
        )}
        <fieldset className="flex items-center gap-1 min-w-0">
          {tools.slice(info.length).map((props, index) => tool(props, index + info.length))}
          <span role="status" className="sr-only">
            {say('karta.dvizhenie-po-karte.scale.status', { scale })}
          </span>
        </fieldset>
      </div>
    </div>
  )
}

interface ToolProps {
  id: string
  label: string
  // Почему кнопка сейчас не сработает: она остаётся на месте и в фокусе, причина — в подсказке.
  limit?: string
  icon: ReactNode
  count?: number
  expanded?: boolean | undefined
  controls?: string | undefined
  onClick: () => void
}

function Tool({
  label,
  limit = '',
  icon,
  count = 0,
  expanded,
  controls,
  onClick,
  stop,
  onFocus,
  onKeyDown,
}: ToolProps & {
  stop: boolean
  onFocus: () => void
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void
}) {
  return (
    <button
      type="button"
      data-tool=""
      tabIndex={stop ? 0 : -1}
      aria-label={label}
      aria-disabled={limit !== ''}
      aria-expanded={expanded}
      aria-controls={controls}
      title={limit || label}
      onClick={limit ? undefined : onClick}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      className={cn(
        'relative inline-flex flex-none items-center justify-center size-control p-0 border-0 rounded-control bg-transparent text-icon cursor-pointer not-aria-disabled:hover:bg-control-hover active:bg-control-active active:transition-none aria-disabled:text-disabled aria-disabled:cursor-default',
        expanded && ON,
        INSIDE,
      )}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {icon}
      </svg>
      <Counter count={count} corner />
    </button>
  )
}
