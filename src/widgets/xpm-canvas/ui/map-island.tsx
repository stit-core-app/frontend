import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { t } from '@/shared/i18n'
import { cn, setOnlyMap, useEscape, useMenu, useOnlyMap } from '@/shared/lib'
import { Counter } from '@/shared/ui/badge'
import { menuRow } from '@/shared/ui/menu'
import { liftToasts } from '@/shared/ui/toast'
import { need } from '../lib/access'
import { type Held, islandCover, islandNarrow, roveTo } from '../lib/island'
import { zoomPercent } from '../lib/zoom'

// Кнопка сведений карты, которую даёт страница: каждая открывает свой вид панели справа.
export interface IslandTool {
  key: string
  // Имя для чтеца, оно же подсказка, если своей нет; число — и в нём: «Открытые комментарии: 3».
  label: string
  tip?: string
  keys?: string
  // «Движение по карте»: такая кнопка встаёт первой в его группе, остальные — в «Сведениях».
  group?: 'move'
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
  // Группа «Правка карты» — первой. Её кнопки с data-tool и tabIndex −1: по ним ведут те же стрелки и та же
  // остановка Tab.
  edit?: ReactNode
  // Кнопки страницы: сведения карты и лупа поиска.
  info?: readonly IslandTool[] | undefined
  // Кнопка «Подробности» — в группе «Движение по карте» перед «Вся карта»; data-tool и tabIndex −1, как у группы правки.
  details?: ReactNode
  mode?: IslandMode | null | undefined
  onWhole: () => void
}

const SHEET = 'bg-raised border border-strong rounded-sheet shadow-overlay pointer-events-auto'
const SHIFT =
  '[transition:translate_var(--motion-transition-panelEnter)] motion-reduce:transition-none'
const INSIDE =
  'focus-visible:outline-[length:calc(var(--border-width-focus)+var(--border-width-default))] focus-visible:outline-offset-[calc(0px-var(--border-width-focus)-var(--border-width-default))]'
const ON =
  'bg-control-active shadow-[inset_0_0_0_var(--border-width-default)_var(--color-border-emphasis)]'
const WHOLE = (
  <>
    <path d="M4 8v-2a2 2 0 0 1 2 -2h2" />
    <path d="M4 16v2a2 2 0 0 0 2 2h2" />
    <path d="M16 4h2a2 2 0 0 1 2 2v2" />
    <path d="M16 20h2a2 2 0 0 0 2 -2v-2" />
  </>
)
const MORE = (
  <>
    <path d="M4 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" />
    <path d="M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" />
    <path d="M18 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" />
  </>
)
const ONLY_MAP = (
  <>
    <path d="M16 4h4v4" />
    <path d="M14 10l6 -6" />
    <path d="M8 20h-4v-4" />
    <path d="M4 20l6 -6" />
    <path d="M16 20h4v-4" />
    <path d="M14 14l6 6" />
    <path d="M8 4h-4v4" />
    <path d="M4 4l6 6" />
  </>
)

// Островок — лист с кнопками карты над полотном. Одна остановка Tab, по кнопкам ведут стрелки, Home и End. Кнопок
// масштаба нет: масштаб — колесом и клавишами «+», «−», «0»; на островке — «Подробности» и «Вся карта».
export function MapIsland({
  zoom,
  cover,
  edit,
  info = [],
  details,
  mode = null,
  onWhole,
}: MapIslandProps) {
  const dock = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  // Кнопка, на которой фокус был последним: на неё вернёт Tab.
  const last = useRef<Element | null>(null)
  const [held, setHeld] = useState<Held | null>(null)
  const modeId = useId()
  const shown = islandCover(cover, held)
  const facts = info.filter((tool) => tool.group !== 'move')
  const moves = info.filter((tool) => tool.group === 'move')
  const place = { translate: `${-shown / 2}px 0` }
  const scale = zoomPercent(zoom)
  // Ширина листа под островком и ширина островка со всеми значками сведений: меряется, пока они на нём.
  const [space, setSpace] = useState(Number.POSITIVE_INFINITY)
  const [wide, setWide] = useState(0)
  const narrow = islandNarrow(wide, space - shown, facts.length)

  useEscape('mode', () => mode?.onCancel(), mode !== null)

  // «Только карта» выключает Esc — последним шагом, а уход с карты возвращает оболочку целиком.
  const only = useOnlyMap()
  useEscape('screen', () => setOnlyMap(false), only)
  useEffect(() => () => setOnlyMap(false), [])

  const hold = useEffectEvent(() => {
    const right = need(dock.current).getBoundingClientRect().right
    setHeld({ cover: shown, room: right - need(bar.current).getBoundingClientRect().right })
  })

  // Уведомления встают над островком и строкой режима: островок говорит, сколько он занимает у низа листа, — и снова,
  // когда его высота меняется вместе со строкой режима.
  useLayoutEffect(() => {
    const node = need(dock.current)
    const lift = () => liftToasts(node.offsetHeight)
    lift()
    const sizes = new ResizeObserver(lift)
    sizes.observe(node)
    return () => {
      sizes.disconnect()
      liftToasts(0)
    }
  }, [])

  // Остановку Tab ставит DOM, а не состояние: кнопки группы правки рисует страница. Набор кнопок сменился — остановка
  // встаёт заново.
  useLayoutEffect(() => {
    const sheet = need(bar.current)
    settle(sheet, last.current)
    const buttons = new MutationObserver(() => settle(sheet, last.current))
    buttons.observe(sheet, { childList: true, subtree: true })
    return () => buttons.disconnect()
  }, [])

  // Лист меряется после каждой отрисовки — панель справа её вызывает — и при смене размера окна.
  useLayoutEffect(() => {
    setSpace(need(dock.current).clientWidth)
    if (!narrow) setWide(need(bar.current).offsetWidth)
  })
  useEffect(() => {
    const lane = need(dock.current)
    const update = () => setSpace(lane.clientWidth)
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  // Наведение, фокус и стрелки слушает сам островок — и на кнопках группы правки.
  useEffect(() => {
    const sheet = need(bar.current)
    const off = new AbortController()
    const { signal } = off
    sheet.addEventListener('pointerenter', () => hold(), { signal })
    sheet.addEventListener('pointerleave', () => setHeld(null), { signal })
    sheet.addEventListener(
      'focusin',
      ({ target }) => {
        if (!(target instanceof Element && target.matches('[data-tool]'))) return
        last.current = target
        settle(sheet, target)
      },
      { signal },
    )
    sheet.addEventListener(
      'keydown',
      (event) => {
        const buttons = [...sheet.querySelectorAll<HTMLElement>('[data-tool]')]
        const at = event.target instanceof HTMLElement ? buttons.indexOf(event.target) : -1
        const next = at < 0 ? null : roveTo(event.key, at, buttons.length)
        if (next === null) return
        event.preventDefault()
        buttons[next]?.focus()
      },
      { signal },
    )
    return () => off.abort()
  }, [])

  return (
    <div
      ref={dock}
      className="absolute inset-x-0 bottom-4 flex flex-col items-center gap-2 pl-[var(--window-shift,0px)] pointer-events-none"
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
            {t('karta.pravka-karty.mode-cancel.action')}
          </button>
        )}
      </div>
      <div
        ref={bar}
        role="toolbar"
        aria-label={t('karta.holst.tools.aria')}
        style={place}
        className={cn(SHIFT, SHEET, 'flex items-center p-1 whitespace-nowrap')}
      >
        {edit && (
          <>
            <fieldset className="flex items-center gap-0.5 min-w-0">{edit}</fieldset>
            <span aria-hidden="true" className="self-stretch w-px m-1 bg-divider" />
          </>
        )}
        {facts.length > 0 && (
          <>
            <fieldset className="flex items-center gap-0.5 min-w-0">
              {narrow ? (
                <MoreTools tools={facts} />
              ) : (
                facts.map(({ key, ...tool }) => <Tool key={key} {...tool} />)
              )}
            </fieldset>
            <span aria-hidden="true" className="self-stretch w-px m-1 bg-divider" />
          </>
        )}
        <fieldset className="flex items-center gap-1 min-w-0">
          {moves.map(({ key, ...tool }) => (
            <Tool key={key} {...tool} />
          ))}
          {details}
          <Tool
            label={t('karta.dvizhenie-po-karte.whole-map.action')}
            icon={WHOLE}
            onClick={onWhole}
          />
          <button
            type="button"
            data-tool=""
            aria-label={t('karta.dvizhenie-po-karte.zen-toggle.aria')}
            aria-pressed={only}
            aria-keyshortcuts={only ? 'Escape' : undefined}
            data-tip={t('karta.dvizhenie-po-karte.zen-toggle.tooltip', {
              state: only ? 'on' : 'off',
            })}
            onClick={() => setOnlyMap(!only)}
            className={cn(TOOL, only && ON, INSIDE)}
          >
            <ToolIcon icon={ONLY_MAP} />
          </button>
          <span role="status" className="sr-only">
            {t('karta.dvizhenie-po-karte.scale.status', { scale })}
          </span>
        </fieldset>
      </div>
    </div>
  )
}

// Одна остановка Tab на островок: tabindex 0 — у кнопки, где фокус был последним, а до первого фокуса — у первой.
function settle(sheet: HTMLElement, last: Element | null) {
  const buttons = [...sheet.querySelectorAll<HTMLElement>('[data-tool]')]
  const stop = buttons.find((button) => button === last) ?? buttons[0]
  // Атрибутом: свойство tabIndex = −1 в happy-dom снимает атрибут, и Tab в тесте берёт кнопку.
  for (const button of buttons) button.setAttribute('tabindex', button === stop ? '0' : '-1')
}

const TOOL =
  'relative inline-flex flex-none items-center justify-center size-control p-0 border-0 rounded-control bg-transparent text-icon cursor-pointer hover:bg-control-hover active:bg-control-active active:transition-none'

function Tool({
  label,
  tip,
  keys,
  icon,
  count = 0,
  expanded,
  controls,
  onClick,
}: Omit<IslandTool, 'key'>) {
  return (
    <button
      type="button"
      data-tool=""
      aria-label={label}
      aria-keyshortcuts={keys}
      aria-expanded={expanded}
      aria-controls={controls}
      data-tip={tip ?? label}
      onClick={onClick}
      className={cn(TOOL, expanded && ON, INSIDE)}
    >
      <ToolIcon icon={icon} />
      <Counter count={count} corner />
    </button>
  )
}

const SHEET_MENU =
  'absolute left-1/2 bottom-full z-10 flex flex-col gap-0.5 min-w-44 mb-3 p-1 -translate-x-1/2 rounded-sheet border border-strong bg-raised shadow-overlay'

// Островку мало места левее панели: значки сведений — пунктами меню «Ещё». Имя кнопки называет то, что в меню.
function MoreTools({ tools }: { tools: readonly IslandTool[] }) {
  const { open, boxRef, buttonRef, toggle, dismiss, openOnArrow } = useMenu()
  const id = useId()
  const label = t(
    tools.some(({ key }) => key === 'comments')
      ? 'karta.holst.more.tooltip'
      : 'karta.holst.more-no-comments.tooltip',
  )
  return (
    <div ref={boxRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        data-tool=""
        aria-label={label}
        data-tip={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={toggle}
        onKeyDown={openOnArrow}
        className={cn(TOOL, tools.some(({ expanded }) => expanded) && ON, INSIDE)}
      >
        <ToolIcon icon={MORE} />
      </button>
      {open && (
        <div id={id} role="menu" aria-label={label} className={SHEET_MENU}>
          {tools.map(({ key, label: name, icon, count = 0, expanded = false, onClick }) => (
            <button
              key={key}
              type="button"
              role="menuitemcheckbox"
              aria-checked={expanded}
              tabIndex={-1}
              data-row=""
              onClick={() => {
                dismiss()
                onClick()
              }}
              className={cn(menuRow, 'border-0 bg-transparent text-left')}
            >
              <ToolIcon icon={icon} />
              <span className="flex-1">{name}</span>
              <Counter count={count} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// Кнопка-признак островка: нажата — признак включён. Подсказка — имя и пояснение; клавиши — и чтецу.
export function IslandToggle({
  label,
  hint,
  keys,
  icon,
  pressed,
  onToggle,
}: {
  label: string
  hint: string
  keys: string
  icon: ReactNode
  pressed: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      data-tool=""
      tabIndex={-1}
      aria-label={label}
      aria-description={hint}
      aria-keyshortcuts={keys}
      aria-pressed={pressed}
      data-tip={`${label}. ${hint}`}
      onClick={onToggle}
      className={cn(TOOL, pressed && ON, INSIDE)}
    >
      <ToolIcon icon={icon} />
    </button>
  )
}

function ToolIcon({ icon }: { icon: ReactNode }) {
  return (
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
  )
}
