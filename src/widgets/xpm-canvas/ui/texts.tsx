import type { XpmNode } from '@/entities/xpm-map'
import { keyed } from '@/shared/lib'
import { type BlockItem, type BlockSection, blockSections, signalSource } from '../lib/block'
import { CHANNEL_ICONS, type Channel, channelChip, channelsOf, channelTitle } from '../lib/channels'
import { type Model, nodeOf, type Wire } from '../lib/model'
import { say } from '../lib/words'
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
}: {
  node: XpmNode
  model: Model
  strip: number | null
}) {
  const maxWidth = strip ?? WIDTH
  const notes = [node.note ?? '', signalSource(node)].filter(Boolean)
  const sections = blockSections(node, model.channels)
  return (
    <div className="xpm-label">
      {hasAnswers(node) ? <Question node={node} /> : <Name node={node} line={strip !== null} />}
      <ChannelRow channels={channelsOf(node.channels, model.channelInfo)} />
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

// Каналы узла — строкой плашек под именем, с переносом рядами. Чтецу их называет описание знака, поэтому строка скрыта.
function ChannelRow({ channels }: { channels: readonly Channel[] }) {
  if (channels.length === 0) return null
  return (
    <div className="xpm-chips" aria-hidden="true">
      {keyed(channels, ({ id }) => id).map(({ key, item }) => (
        <ChannelChip key={key} channel={item} />
      ))}
    </div>
  )
}

function ChannelChip({ channel }: { channel: Channel }) {
  const { word, icon } = channelChip(channel)
  return (
    <span
      className="xpm-chip"
      title={say('karta.karta-processa.node-channel.tooltip', { channel: channelTitle(channel) })}
    >
      <svg className="xpm-chip-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d={CHANNEL_ICONS[icon]} />
      </svg>
      {word}
    </span>
  )
}

// Описание знака для чтеца: каналы полными именами; без каналов — описания нет.
export function channelsDescription(node: XpmNode, model: Model): string | undefined {
  const channels = channelsOf(node.channels, model.channelInfo)
  if (channels.length === 0) return undefined
  return say('karta.karta-processa.node-channels.aria', {
    channels: channels.map(({ name }) => name).join(', '),
  })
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
