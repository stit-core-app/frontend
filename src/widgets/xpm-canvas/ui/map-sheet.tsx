import { type KeyboardEvent, useLayoutEffect, useState } from 'react'
import { useStore } from 'zustand'
import { elementRef } from '@/entities/xpm-map'
import type { FilterView } from '@/features/channel-filter'
import { t } from '@/shared/i18n'
import { need, nth } from '../lib/access'
import { cardWorthy } from '../lib/block'
import { half, labelMargin, UNIT } from '../lib/geometry'
import { firstSign, isMenuKey, signStep } from '../lib/keys'
import type { MapText } from '../lib/labels'
import type { MapLayout } from '../lib/layout'
import { type ChannelMarks, channelMarks, quietMarks } from '../lib/marks'
import { type Model, nodeOf } from '../lib/model'
import { nodeTip, textTip } from '../lib/tips'
import { createHover, type HoverStore, setHover } from '../model/hover'
import { watchLitLine } from '../model/lit-line'
import { lineId, type MapSelection, type Select } from '../model/selection'
import { FilterLines, nodeMark, textMark } from './map-filter'
import { MapLines } from './map-lines'
import { MapHits, MapPaths, type Point } from './map-paths'
import { ZoneButton, ZoneHits } from './map-zones'
import { Sign } from './sign'
import {
  ChannelText,
  channelsDescription,
  DelayText,
  JointMark,
  LineText,
  NodeLabel,
  ZoneText,
} from './texts'
import './map-marks.css'

interface MapSheetProps {
  // Адрес карты: кнопка знака несёт адрес своего элемента, по нему знак находят агент и тесты.
  slug: string
  model: Model
  layout: MapLayout
  selected: MapSelection | null
  // Идёт режим правки: тихих знаков направления нет.
  editing?: boolean
  onSelect: Select
  // Меню знака: правая кнопка мыши, Shift+F10 или клавиша меню на знаке. Нет — меню нет.
  onMenu?: ((id: string) => void) | undefined
  // Фильтр по каналам: не подошедшее бледнее, линии с ярким концом — поверх.
  filter?: FilterView | null | undefined
  // Открытые ветки комментариев у знаков: число на отметке над знаком, нажатие ведёт к ветке.
  talks?: ReadonlyMap<string, number> | undefined
  onTalk?: ((id: string) => void) | undefined
}

// Карта на 100 %: полосы дорожек, линии, подписи и узлы. У знаков одна остановка Tab — выбранный знак, последний в
// фокусе или первый знак карты; по остальным ведут стрелки.
export function MapSheet({
  slug,
  model,
  layout,
  selected,
  editing = false,
  onSelect,
  onMenu,
  filter,
  talks,
  onTalk,
}: MapSheetProps) {
  const [focused, setFocused] = useState<string | null>(null)
  // Наведение — в хранилище листа, а не в его состоянии: лист на него не перерисовывается.
  const [hover] = useState(() => createHover(layout))
  useLayoutEffect(() => {
    setHover(hover, { layout })
  }, [hover, layout])
  useLayoutEffect(() => watchLitLine((lit) => setHover(hover, { lit })), [hover])
  const point: Point = (event, next) => {
    if (event.pointerType !== 'touch') setHover(hover, { pointer: next })
  }
  const focus = (id: string, visible: boolean) => {
    setFocused(id)
    setHover(hover, { keyboard: visible ? { kind: 'node', id } : null })
  }
  const blur = () => setHover(hover, { keyboard: null })
  const chosen = selected?.kind === 'node' ? selected.id : null
  const marks = channelMarks(model, chosen)
  // Без подробностей у плашек узлов, которых не подсветил выбор, — тихие знаки «Вход» и «Выход».
  const quiet = layout.level === 'overview' && !editing
  const shown = new Set(layout.nodes.map(({ node }) => node.id))
  const stop = [chosen, focused].find((id) => id !== null && shown.has(id)) ?? firstSign(layout)

  // Shift со стрелкой двигает саму карту — это клавиша окна.
  const step = (event: KeyboardEvent<HTMLButtonElement>, from: string) => {
    if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return
    const next = signStep(layout, from, event.key)
    if (next === undefined) return
    event.preventDefault()
    const sheet = event.currentTarget.closest('.xpm-map')
    const target = [...(sheet?.querySelectorAll<HTMLElement>('[data-node]') ?? [])].find(
      (element) => element.dataset.node === next,
    )
    target?.querySelector<HTMLElement>('.xpm-sign')?.focus()
  }

  return (
    <>
      {layout.lanes.map(({ id, top, bottom }, index) => (
        <div
          key={id}
          className="xpm-band"
          style={{ top: top * UNIT, height: (bottom - top) * UNIT, background: laneTone(index) }}
        />
      ))}
      {/* тень прежнего вида при смене вида (lib/fold): над полосами дорожек, под линиями и узлами */}
      <div className="xpm-ghost" aria-hidden="true" inert />
      <MapLines layout={layout} />
      {filter?.on && <FilterLines layout={layout} filter={filter} />}
      <ZoneHits zones={layout.zones} selected={selected} onSelect={onSelect} />
      <MapPaths layout={layout} selected={selected} hover={hover} />
      <MapHits
        layout={layout}
        model={model}
        chosen={selectedLine(selected) ?? null}
        onPoint={point}
      />
      {layout.texts.map((text) => {
        const line = lineOf(text, model)
        const tip = textTip(text, model)
        return (
          <div
            key={`${text.kind} ${text.key}`}
            className="xpm-text"
            data-line={line}
            data-flt={textMark(filter, text, model)}
            data-tip={tip && line !== selectedLine(selected) ? t(tip) : undefined}
            style={{ left: text.box[0] * UNIT, top: text.box[1] * UNIT }}
            onPointerEnter={line ? (event) => point(event, { kind: 'line', id: line }) : undefined}
            onPointerLeave={line ? (event) => point(event, null) : undefined}
          >
            <TextContent
              text={text}
              model={model}
              brief={layout.level === 'overview'}
              selected={selected}
              onSelect={onSelect}
            />
          </div>
        )
      })}
      {layout.nodes.map((place) => (
        <NodeView
          key={place.node.id}
          slug={slug}
          place={place}
          model={model}
          pressed={chosen === place.node.id}
          stop={stop === place.node.id}
          hover={hover}
          marks={marks.get(place.node.id) ?? (quiet ? quietMarks(place.node) : undefined)}
          quiet={quiet && !marks.has(place.node.id)}
          dim={nodeMark(filter, place.node.id)}
          glow={filter?.on ? filter.lit.get(place.node.id) : undefined}
          talks={talks?.get(place.node.id) ?? 0}
          brief={layout.level === 'overview'}
          onSelect={onSelect}
          onMenu={onMenu}
          onTalk={onTalk}
          onFocus={focus}
          onBlur={blur}
          onPoint={point}
          onStep={step}
        />
      ))}
    </>
  )
}

const selectedLine = (selected: MapSelection | null) =>
  selected?.kind === 'link' ? selected.id : undefined

// Подпись линии нажимается, как сама линия; задержка — нет.
const LINE_TEXTS = new Set<MapText['kind']>(['line', 'branch', 'channel'])

const lineOf = ({ kind, key }: MapText, model: Model) =>
  LINE_TEXTS.has(kind) ? lineId(nth(model.wires, Number(key))) : undefined

// Шесть тонов дорожек по кругу.
export const laneTone = (index: number) => `var(--map-lane-${(index % 6) + 1})`

function NodeView({
  slug,
  place: { node, x, y, strip },
  model,
  pressed,
  stop,
  hover,
  marks,
  quiet,
  dim,
  glow,
  talks,
  brief,
  onSelect,
  onMenu,
  onTalk,
  onFocus,
  onBlur,
  onPoint,
  onStep,
}: {
  slug: string
  place: MapLayout['nodes'][number]
  model: Model
  pressed: boolean
  // Знак — остановка Tab на карте.
  stop: boolean
  // Наведение листа: у знака рамка, когда он — конец линии под указателем или сам подсвечен.
  hover: HoverStore
  // Каналы, которые горят у знака при выборе узла, или тихие знаки его «Входа» и «Выхода».
  marks: ChannelMarks | undefined
  quiet: boolean
  // Под фильтром по каналам: знак не подошёл — бледнее; у подошедшего горят плашки выбранных каналов.
  dim: 'dim' | undefined
  glow: ReadonlySet<string> | undefined
  // Открытых веток комментариев у знака; ноль — отметки нет.
  talks: number
  brief: boolean
  onSelect: Select
  onMenu: ((id: string) => void) | undefined
  onTalk: ((id: string) => void) | undefined
  // visible — фокус с клавиатуры: он подсвечивает пути знака, как наведение.
  onFocus: (id: string, visible: boolean) => void
  onBlur: () => void
  onPoint: Point
  onStep: (event: KeyboardEvent<HTMLButtonElement>, from: string) => void
}) {
  const lit = useStore(hover, (state) => state.ends.has(node.id))
  const side = half(node)
  const size = 2 * side * UNIT
  return (
    <div
      className="xpm-node"
      data-node={node.id}
      data-put={lit ? '' : undefined}
      data-flt={dim}
      style={{ left: (x - side) * UNIT, top: (y - side) * UNIT }}
    >
      <button
        type="button"
        className="xpm-sign"
        data-ref={elementRef(slug, node.type, node.id)}
        aria-label={t('karta.karta-processa.node.aria', { kind: node.type, name: node.name })}
        aria-description={channelsDescription(node, model, marks)}
        aria-pressed={pressed}
        // без подробностей у знака с блоком — карточка, а не подсказка
        data-tip={
          pressed || (brief && cardWorthy(node, model.channels)) ? undefined : t(nodeTip(node))
        }
        tabIndex={stop ? 0 : -1}
        style={{ width: size, height: size }}
        onClick={() => onSelect(pressed ? null : { kind: 'node', id: node.id })}
        onFocus={(event) => onFocus(node.id, event.currentTarget.matches(':focus-visible'))}
        onBlur={onBlur}
        onPointerEnter={(event) => onPoint(event, { kind: 'node', id: node.id })}
        onPointerLeave={(event) => onPoint(event, null)}
        onContextMenu={(event) => {
          if (!onMenu) return
          event.preventDefault()
          onMenu(node.id)
        }}
        onKeyDown={(event) => {
          if (onMenu && isMenuKey(event)) {
            event.preventDefault()
            onMenu(node.id)
            return
          }
          onStep(event, node.id)
        }}
      >
        <Sign node={node} />
      </button>
      {talks > 0 && (
        <TalkMark count={talks} name={node.name} size={size} onOpen={() => onTalk?.(node.id)} />
      )}
      <div style={labelMargin(node, strip !== null)}>
        <NodeLabel
          node={node}
          channels={model.channels}
          channelInfo={model.channelInfo}
          strip={strip}
          marks={marks}
          quiet={quiet}
          glow={glow}
          brief={brief}
        />
      </div>
    </div>
  )
}

// Отметка открытых комментариев на правом верхнем углу знака: значок и число. Число лежит в квадрате знака — подписи
// и линии соседей до него не доходят. Едет и масштабируется с картой; в порядке Tab её нет — к веткам с клавиатуры
// ведёт «К комментариям» в панели знака.
function TalkMark({
  count,
  name,
  size,
  onOpen,
}: {
  count: number
  name: string
  size: number
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      className="absolute inline-flex items-center gap-0.5 h-4 px-1 rounded-tag border border-strong bg-raised text-caption-strong text-primary whitespace-nowrap cursor-pointer hover:bg-control-hover"
      style={{ left: size + 6, top: -7, transform: 'translateX(-100%)' }}
      tabIndex={-1}
      aria-label={t('karta.holst.mark-open.aria', {
        mark: t('karta.karta-processa.comment-mark.aria', { count }),
        name,
      })}
      onClick={onOpen}
    >
      <svg
        viewBox="0 0 24 24"
        width="10"
        height="10"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M8 9h8M8 13h6M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-5l-5 3v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3h12z" />
      </svg>
      {count}
    </button>
  )
}

function TextContent({
  text,
  model,
  brief,
  selected,
  onSelect,
}: {
  text: MapText
  model: Model
  brief: boolean
  selected: MapSelection | null
  onSelect: Select
}) {
  const { kind, key, width = 0 } = text
  const { channels } = model
  switch (kind) {
    case 'stage':
      return <span className="xpm-stage-name">{find(model.stages, key).name}</span>
    case 'row':
      return (
        <span className="xpm-row-name">
          {need(model.rows.find(({ lane, id }) => `${lane}/${id}` === key)).name}
        </span>
      )
    case 'corridor':
      return <span className="xpm-line-text">{find(model.corridors, key).note}</span>
    case 'joint':
      return <JointMark node={nodeOf(model, key)} model={model} />
    case 'zone': {
      const zone = find(model.zones, key)
      return (
        <ZoneButton
          id={key}
          blank={zone.kind === 'белое пятно'}
          selected={selected}
          onSelect={onSelect}
        >
          <ZoneText zone={zone} width={width} brief={brief} />
        </ZoneButton>
      )
    }
    case 'unknown':
      return (
        <ZoneButton id={key} blank mark selected={selected} onSelect={onSelect}>
          <span className="xpm-unknown">?</span>
        </ZoneButton>
      )
    case 'channel':
      return <ChannelText wire={nth(model.wires, Number(key))} channels={channels} />
    case 'delay':
      return <DelayText wire={nth(model.wires, Number(key))} brief={brief} />
    default:
      return <LineText wire={nth(model.wires, Number(key))} model={model} />
  }
}

const find = <T extends { id: string }>(list: readonly T[], id: string) =>
  need(list.find((item) => item.id === id))
