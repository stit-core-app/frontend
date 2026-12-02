import type { XpmNode } from '@/entities/xpm-map'
import { type TextKey, t } from '@/shared/i18n'
import { keyed } from '@/shared/lib'
import { type BlockItem, type BlockSection, blockSections, signalSource } from '../lib/block'
import { CHANNEL_ICONS, type Channel, channelChip, channelsOf, channelTitle } from '../lib/channels'
import { type ChannelMarks, spareChannels } from '../lib/marks'
import { type Model, nodeOf, type Wire } from '../lib/model'
import { Icon } from './icon'
import './map-channels.css'

type Channels = Model['channels']
type Zone = Model['zones'][number]

// Ширина подписи узла в px; у события в ряду вех её выбирает раскладка.
const WIDTH = 256

// Подпись узла: имя с номером, плашки каналов, уточнение, источник сигнала и разделы блока. У триггера с таблицей
// решений имя стоит рядом с ней. strip — ширина подписи события в ряду вех: имя там одной строкой.
export function NodeLabel({
  node,
  model,
  strip,
  marks,
  spare = false,
}: {
  node: XpmNode
  model: Model
  strip: number | null
  // Каналы, которые горят при выборе точки.
  marks?: ChannelMarks | undefined
  // Для замера: с местом под временные плашки, чтобы при выборе точки карта не прыгала.
  spare?: boolean
}) {
  const maxWidth = strip ?? WIDTH
  const notes = [node.note ?? '', signalSource(node)].filter(Boolean)
  const sections = blockSections(node, model.channels)
  return (
    <div className="xpm-label">
      {hasAnswers(node) ? <Question node={node} /> : <Name node={node} line={strip !== null} />}
      <ChannelRow chips={chipsOf(node, model, marks, spare)} />
      {keyed(notes, String).map(({ key, item }) => (
        <div key={key} className="xpm-dim" style={{ maxWidth }}>
          {item}
        </div>
      ))}
      {sections.length > 0 && (
        <div className="xpm-block" style={{ maxWidth }}>
          {keyed(sections, ({ title }) => title).map(({ key, item }) => (
            <Section key={key} section={item} />
          ))}
        </div>
      )}
    </div>
  )
}

export const hasAnswers = (node: XpmNode) => node.type === 'trigger' && node.table !== undefined

// Плашка канала: side — горит ли она при выборе и чем, входом, выходом или обоими; extra — временная, канала нет
// среди каналов точки.
interface Chip {
  channel: Channel
  side: Side
  extra: boolean
}

type Side = '' | 'in' | 'out' | 'both'

// Значки «Вход», «Выход» и оба — у горящей плашки вместо значка канала.
const SIDE_ICONS = {
  in: 'M14 12l-10 0M14 12l-4 4M14 12l-4 -4M20 4l0 16',
  out: 'M20 12l-10 0M20 12l-4 4M20 12l-4 -4M4 4l0 16',
  both: 'M2 12h6M5 9l3 3l-3 3M10 5v14M14 5v14M14 12h7M18 9l3 3l-3 3',
} as const

const sideOf = (id: string, marks: ChannelMarks | undefined): Side => {
  if (!marks) return ''
  if (marks.in.has(id)) return marks.out.has(id) ? 'both' : 'in'
  return marks.out.has(id) ? 'out' : ''
}

// Плашки узла: свои каналы, а горящие каналы, которых среди своих нет, — временными в конце строки. В замере
// временные стоят всегда: место под них держится заранее.
function chipsOf(
  node: XpmNode,
  model: Model,
  marks: ChannelMarks | undefined,
  spare: boolean,
): Chip[] {
  const own = channelsOf(node.channels, model.channelInfo)
  const ids = new Set(own.map(({ id }) => id))
  const lit = spare ? spareChannels(node) : [...(marks?.in ?? []), ...(marks?.out ?? [])]
  const extra = channelsOf(
    [...new Set(lit)].filter((id) => !ids.has(id)),
    model.channelInfo,
  )
  return [
    ...own.map((channel) => ({ channel, side: sideOf(channel.id, marks), extra: false })),
    ...extra.map((channel) => ({ channel, side: sideOf(channel.id, marks), extra: true })),
  ]
}

// Каналы узла — строкой плашек под именем, с переносом рядами. Чтецу их называет описание знака, поэтому строка скрыта.
function ChannelRow({ chips }: { chips: readonly Chip[] }) {
  if (chips.length === 0) return null
  return (
    <div className="xpm-chips" aria-hidden="true">
      {keyed(chips, ({ channel }) => channel.id).map(({ key, item }) => (
        <ChannelChip key={key} chip={item} />
      ))}
    </div>
  )
}

// Подсказка плашки: горящей — по стороне, у канала и входа, и выхода — обе.
const TIPS: Record<Side, readonly TextKey[]> = {
  '': ['karta.karta-processa.node-channel.tooltip'],
  in: ['karta.karta-processa.node-channel-in.tooltip'],
  out: ['karta.karta-processa.node-channel-out.tooltip'],
  both: [
    'karta.karta-processa.node-channel-in.tooltip',
    'karta.karta-processa.node-channel-out.tooltip',
  ],
}

function ChannelChip({ chip: { channel, side, extra } }: { chip: Chip }) {
  const { word, icon } = channelChip(channel)
  const title = { channel: channelTitle(channel) }
  return (
    <span
      className="xpm-chip"
      data-side={side || undefined}
      data-extra={extra || undefined}
      data-tip={TIPS[side].map((key) => t(key, title)).join('. ')}
    >
      <svg className="xpm-chip-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d={side ? SIDE_ICONS[side] : CHANNEL_ICONS[icon]} />
      </svg>
      {word}
    </span>
  )
}

// Описание знака для чтеца: свои каналы полными именами, а при выборе — ещё каналы входа и выхода, которые горят.
// Без каналов описания нет.
export function channelsDescription(
  node: XpmNode,
  model: Model,
  marks?: ChannelMarks,
): string | undefined {
  const chips = chipsOf(node, model, marks, false)
  const names = (list: readonly Chip[]) => list.map(({ channel }) => channel.name).join(', ')
  const own = chips.filter(({ extra }) => !extra)
  const ins = chips.filter(({ side }) => side === 'in' || side === 'both')
  const outs = chips.filter(({ side }) => side === 'out' || side === 'both')
  const parts = [
    own.length > 0 ? t('karta.karta-processa.node-channels.aria', { channels: names(own) }) : '',
    ins.length > 0 ? t('karta.karta-processa.node-channels-in.aria', { channels: names(ins) }) : '',
    outs.length > 0
      ? t('karta.karta-processa.node-channels-out.aria', { channels: names(outs) })
      : '',
  ].filter(Boolean)
  return parts.length > 0 ? parts.join('. ') : undefined
}

function Name({ node, line = false }: { node: XpmNode; line?: boolean }) {
  return (
    <div className={line ? 'xpm-name xpm-name-line' : 'xpm-name'}>
      {node.name}
      <span className="xpm-id">,&nbsp;{node.id}</span>
    </div>
  )
}

// Вопрос триггера и его таблица решений: верх таблицы — у центра ромба, от каждой её строки идёт своя линия.
export function Question({ node }: { node: XpmNode }) {
  const { columns = [], rows = [] } = node.table ?? {}
  const table = [columns, ...rows.map(({ cells }) => cells)]
  return (
    <div className="xpm-question">
      <Name node={node} />
      <Table className="xpm-answers" rows={table} column="max-content" />
    </div>
  )
}

function Table({
  className,
  rows,
  column,
}: {
  className: string
  rows: readonly string[][]
  column: string
}) {
  const [head = [], ...body] = rows
  return (
    <table
      className={className}
      style={{ gridTemplateColumns: `repeat(${Math.max(1, head.length)}, ${column})` }}
    >
      <thead>
        <tr>
          {keyed(head, String).map(({ key, item }) => (
            <th key={key}>{item}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {keyed(body, (cells) => cells.join(' ')).map(({ key, item }) => (
          <tr key={key}>
            {keyed(item, String).map((cell) => (
              <td key={cell.key}>{cell.item}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Section({ section }: { section: BlockSection }) {
  const { title, items = [], barriers = [], table } = section
  return (
    <div className="xpm-section">
      <div className="xpm-section-title">{title}</div>
      {keyed(items, ({ text }) => text).map(({ key, item }) => (
        <div key={key} className="xpm-item">
          <ItemText item={item} />
        </div>
      ))}
      {keyed(barriers, ({ text }) => text).map(({ key, item: { text, basis, remedies } }) => (
        <div key={key} className="xpm-barrier">
          {text}
          {basis && <span className="xpm-mark">({basis})</span>}
          {keyed(remedies, (remedy) => remedy.text).map((remedy) => (
            <div key={remedy.key} className="xpm-remedy">
              <ItemText item={remedy.item} />
            </div>
          ))}
        </div>
      ))}
      {table && <Table className="xpm-table" rows={table} column="minmax(min-content, auto)" />}
    </div>
  )
}

function ItemText({ item: { channel, text, thing, tag } }: { item: BlockItem }) {
  return (
    <>
      {channel && <span className="xpm-dim">{channel}: </span>}
      {text}
      {thing && <span className="xpm-mark">вещь</span>}
      {tag && (
        <span className="xpm-tag" data-status={tag}>
          {tag}
        </span>
      )}
    </>
  )
}

// Участники совместной точки: значки и имена. Имён нет — совместность кончилась, стоит значок своей дорожки.
export function JointMark({ node, model }: { node: XpmNode; model: Model }) {
  const people = (node.joint ?? []).map((who) => (typeof who === 'string' ? { name: who } : who))
  const form = model.lanes.find(({ id }) => id === node.lane)?.form
  const icons = people.length > 0 ? people : [{ name: '', form }]
  return (
    <div className="xpm-joint">
      {keyed(icons, ({ name }) => name).map(({ key, item }) => (
        <Icon key={key} form={item.form} size={19.2} />
      ))}
      {people.length > 0 && <span>+ {people.map(({ name }) => name).join(', ')}</span>}
    </div>
  )
}

export function ZoneText({ zone, width }: { zone: Zone; width: number }) {
  return (
    <div className="xpm-zone-text" style={{ maxWidth: width }}>
      <span className="xpm-zone-title">
        {zone.kind === 'серая зона' ? 'Серая зона' : 'Белое пятно'}
      </span>
      {zone.note && <span>{zone.note}</span>}
    </div>
  )
}

// Подпись линии; у ветки триггера — курсивом: она стоит у самой вершины ромба.
export function LineText({ wire, model }: { wire: Wire; model: Model }) {
  const branch = wire.kind === 'flow' && nodeOf(model, wire.from).type === 'trigger'
  return <span className={branch ? 'xpm-branch' : 'xpm-line-text'}>{wire.label}</span>
}

export function DelayText({ wire }: { wire: Wire }) {
  return (
    <div className="xpm-delay">
      <div>{wire.delay?.time}</div>
      {wire.delay?.reason && <div className="xpm-dim">{wire.delay.reason}</div>}
    </div>
  )
}

export function ChannelText({ wire, channels }: { wire: Wire; channels: Channels }) {
  return <span className="xpm-line-text xpm-dim">{channels.get(wire.channel) ?? wire.channel}</span>
}
