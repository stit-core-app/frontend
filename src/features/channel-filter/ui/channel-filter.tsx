import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from 'react'
import { DIRECTION_SIGNS, type XpmMap } from '@/entities/xpm-map'
import { type TextKey, t } from '@/shared/i18n'
import { invariant } from '@/shared/lib'
import { useSidePanelEdge } from '@/shared/ui/side-panel'
import {
  type Choice,
  channelCount,
  channelDirs,
  type Direction,
  type FilterView,
  type LiveChoice,
  type MapChannel,
  toggleChannel,
  toggleChoice,
  usedChannels,
} from '../model/filter'
import './channel-filter.css'

const KEY = 'karta.karta-processa.channel-filter'

const WORDS: Record<Direction, TextKey> = {
  in: `${KEY}-in.label`,
  out: `${KEY}-out.label`,
  any: `${KEY}-any.label`,
}
const NAMES: Record<Direction, TextKey> = {
  in: `${KEY}-in.aria`,
  out: `${KEY}-out.aria`,
  any: `${KEY}-any.aria`,
}
const TIPS: Record<Direction, TextKey> = {
  in: `${KEY}-in.tooltip`,
  out: `${KEY}-out.tooltip`,
  any: `${KEY}-any.tooltip`,
}

// Между плашкой и краем видимой части карты.
const GAP = 8

// Первая строка канала: на неё встаёт фокус, когда окно открылось или последний выбор сняли крестиком.
const PICKABLE = '[data-flt-item]'

const FUNNEL =
  'M4 4h16v2.172a2 2 0 0 1 -.586 1.414l-4.414 4.414v7l-6 2v-8.5l-4.48 -4.928a2 2 0 0 1 -.52 -1.345v-2.227z'
const CROSS = 'M18 6l-12 12M6 6l12 12'

export interface ChannelPlateLook {
  word: string
  // Путь значка канала, линия 2 на поле 24.
  icon: string
}

interface ChannelFilterProps {
  map: XpmMap
  choices: readonly LiveChoice[]
  view: FilterView
  // Слово и значок плашки канала — те же, что под именами узлов.
  look: (channel: MapChannel) => ChannelPlateLook
  // Режим правки: фильтр не действует, окно закрыто.
  quiet: boolean
  onChange: (choices: Choice[]) => void
  // Окно карты: плашка стоит левее его полосы прокрутки.
  frameOf: () => HTMLElement | null
  // Место плашки в ряду полосы этапов — её ширина с зазорами: имена этапов под плашку не встают.
  onRoom: (width: number) => void
}

// Фильтр по каналам: плашка «Каналы» в правом верхнем углу видимой части карты и окно «Каналы карты» под ней. Узлы
// с выбранными каналами — ярко, остальное бледнее, но на месте. Фильтр — вид, карту он не меняет.
export function ChannelFilter({
  map,
  choices,
  view,
  look,
  quiet,
  onChange,
  frameOf,
  onRoom,
}: ChannelFilterProps) {
  const [open, setOpen] = useState(false)
  const shown = open && !quiet
  const layer = useRef<HTMLDivElement>(null)
  const chip = useRef<HTMLButtonElement>(null)
  const boxId = useId()
  const titleId = useId()
  // Плашка встаёт левее того, что занимает правый край: открытой панели или язычка спрятанной.
  const cover = useSidePanelEdge()
  const report = useEffectEvent(onRoom)
  const findFrame = useEffectEvent(frameOf)

  // Полоса прокрутки окна карты появляется и пропадает с масштабом: плашка встаёт левее неё без отрисовки React.
  useLayoutEffect(() => {
    const own = layer.current
    const frame = findFrame()
    if (!own || !frame) return
    const update = () =>
      own.style.setProperty('--flt-gutter', `${frame.offsetWidth - frame.clientWidth}px`)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    const button = chip.current
    invariant(button, 'плашка фильтра в разметке')
    const measure = () => report(button.offsetWidth + 2 * GAP)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(button)
    return () => {
      observer.disconnect()
      report(0)
    }
  }, [])

  useLayoutEffect(() => {
    layer.current?.style.setProperty('--flt-cover', `${cover}px`)
  }, [cover])

  // Открытое окно: фокус — на первую кнопку, которую можно нажать; нажатие мимо и уход фокуса закрывают. Esc закрывает
  // его раньше других шагов и возвращает фокус на плашку; выбор знака на карте остаётся.
  useEffect(() => {
    const own = layer.current
    if (!shown || !own) return
    own.querySelector<HTMLElement>(PICKABLE)?.focus()
    const outside = (target: EventTarget | null) => target instanceof Node && !own.contains(target)
    const onPointerDown = (event: PointerEvent) => {
      if (outside(event.target)) setOpen(false)
    }
    const onFocusOut = (event: FocusEvent) => {
      if (outside(event.relatedTarget)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
      chip.current?.focus()
    }
    const off = new AbortController()
    document.addEventListener('pointerdown', onPointerDown, { signal: off.signal })
    own.addEventListener('focusout', onFocusOut, { signal: off.signal })
    own.addEventListener('keydown', onKeyDown, { signal: off.signal })
    return () => off.abort()
  }, [shown])

  // Крестик снял выбор — фокус на следующий крестик, после последнего — на первую кнопку направления.
  const drop = (choice: LiveChoice, index: number) => {
    onChange(choices.filter(({ id }) => id !== choice.id))
    queueMicrotask(() => {
      const own = layer.current
      invariant(own, 'слой фильтра в разметке')
      const drops = own.querySelectorAll<HTMLElement>('[data-flt-drop]')
      const next =
        drops[Math.min(index, drops.length - 1)] ?? own.querySelector<HTMLElement>(PICKABLE)
      next?.focus()
    })
  }

  const count = choices.length
  const status =
    count === 0
      ? ''
      : view.shown === 0
        ? t(`${KEY}-none.status`)
        : t(`${KEY}-shown.status`, { shown: view.shown, total: view.total })

  return (
    <div ref={layer} className="xpm-flt">
      <button
        ref={chip}
        type="button"
        className="xpm-flt-chip"
        aria-haspopup="dialog"
        aria-expanded={shown}
        aria-controls={shown ? boxId : undefined}
        aria-label={
          count === 0
            ? t(`${KEY}.aria`)
            : t(`${KEY}-on.aria`, { count, shown: view.shown, total: view.total })
        }
        data-tip={t(`${KEY}.tooltip`)}
        data-tip-place="below"
        onClick={() => setOpen(!shown)}
      >
        <Glyph path={FUNNEL} size={14} />
        <span aria-hidden="true">{t(`${KEY}.action`)}</span>
        {count > 0 && (
          <span className="xpm-flt-count" aria-hidden="true">
            {count}
          </span>
        )}
      </button>
      {shown && (
        <div id={boxId} role="dialog" aria-labelledby={titleId} className="xpm-flt-box">
          <div className="xpm-flt-head">
            <h2 id={titleId}>{t(`${KEY}.section-title`)}</h2>
            <button
              type="button"
              className="xpm-flt-reset"
              aria-disabled={count === 0}
              onClick={() => {
                if (count > 0) onChange([])
              }}
            >
              {t(`${KEY}-reset.action`)}
            </button>
          </div>
          <fieldset className="xpm-flt-chosen" aria-label={t(`${KEY}-chosen.aria`)}>
            {count === 0 && <span className="xpm-flt-hint">{t(`${KEY}-empty.hint`)}</span>}
            {choices.map((choice, index) => {
              const plate = look(choice.channel)
              const name = t(NAMES[choice.dir], { channel: choice.channel.name })
              return (
                <span key={choice.id} className="xpm-flt-pick">
                  <Glyph path={choice.dir === 'any' ? plate.icon : DIRECTION_SIGNS[choice.dir]} />
                  <span aria-hidden="true">{plate.word}</span>
                  {choice.dir !== 'any' && <span aria-hidden="true">{t(WORDS[choice.dir])}</span>}
                  <button
                    type="button"
                    className="xpm-flt-drop"
                    data-flt-drop=""
                    aria-label={t(`${KEY}-remove.aria`, { choice: name })}
                    onClick={() => drop(choice, index)}
                  >
                    <Glyph path={CROSS} />
                  </button>
                </span>
              )
            })}
          </fieldset>
          <ul className="xpm-flt-list">
            {usedChannels(map).map((channel) => (
              <ChannelRow
                key={channel.id}
                channel={channel}
                look={look(channel)}
                nodes={channelCount(map, channel.id)}
                dirs={channelDirs(map, channel.id)}
                chosen={choices.find(({ id }) => id === channel.id)?.dir}
                onToggle={() => onChange(toggleChannel(choices, channel.id))}
                onPick={(dir) => onChange(toggleChoice(choices, { id: channel.id, dir }))}
              />
            ))}
          </ul>
          <p className="xpm-flt-status" role="status">
            {status}
          </p>
        </div>
      )}
    </div>
  )
}

function ChannelRow({
  channel,
  look,
  nodes,
  dirs,
  chosen,
  onToggle,
  onPick,
}: {
  channel: MapChannel
  look: ChannelPlateLook
  nodes: number
  dirs: readonly Direction[]
  chosen: Direction | undefined
  onToggle: () => void
  onPick: (dir: Direction) => void
}) {
  const row = useRef<HTMLButtonElement>(null)
  const title = channel.note ? `${channel.name} — ${channel.note}` : channel.name
  const picked = chosen !== undefined
  return (
    <li>
      <button
        ref={row}
        type="button"
        className="xpm-flt-row"
        data-flt-item=""
        aria-pressed={picked}
        aria-label={channel.name}
        data-tip={t('karta.karta-processa.node-channel.tooltip', { channel: title })}
        onClick={onToggle}
      >
        <span className="xpm-flt-plate" data-lit={picked ? '' : undefined}>
          <Glyph path={look.icon} />
          {look.word}
        </span>
        <span className="xpm-flt-nodes" aria-hidden="true">
          {nodes}
        </span>
      </button>
      {picked && dirs.length > 1 && (
        <fieldset className="xpm-flt-dirs" aria-label={channel.name}>
          {dirs.map((dir) => (
            <button
              key={dir}
              type="button"
              className="xpm-flt-dir"
              aria-pressed={chosen === dir}
              aria-label={t(NAMES[dir], { channel: channel.name })}
              data-tip={t(TIPS[dir])}
              onClick={() => {
                onPick(dir)
                if (chosen === dir) queueMicrotask(() => row.current?.focus())
              }}
            >
              {dir !== 'any' && <Glyph path={DIRECTION_SIGNS[dir]} />}
              <span aria-hidden="true">{t(WORDS[dir])}</span>
            </button>
          ))}
        </fieldset>
      )}
    </li>
  )
}

function Glyph({ path, size = 12 }: { path: string; size?: number }) {
  return (
    <svg
      className="xpm-flt-glyph"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  )
}
