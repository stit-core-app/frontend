import { Fragment } from 'react'
import { ChannelPlate, DIRECTION_SIGNS, type XpmNode } from '@/entities/xpm-map'
import { type TextKey, t } from '@/shared/i18n'
import { keyed } from '@/shared/lib'
import {
  type BlockItem,
  type BlockSection,
  blockSections,
  PLATED,
  signalSource,
} from '../lib/block'
import { type ChannelWord, channelByRef, channelParts, channelWords } from '../lib/block-channels'
import { CHANNEL_ICONS, type Channel, channelChip, channelsOf, channelTitle } from '../lib/channels'
import { type ChannelMarks, spareChannels } from '../lib/marks'
import { type Model, nodeOf, type Wire } from '../lib/model'
import { MEANS_STATUS, sectionTip } from '../lib/tips'
import { Icon } from './icon'
import './map-channels.css'

type Channels = Model['channels']
type Zone = Model['zones'][number]

// Ширина подписи узла в px; у события в ряду вех её выбирает раскладка.
const WIDTH = 256

// Подпись узла: имя с номером, плашки каналов, уточнение, источник сигнала и разделы блока. У триггера с таблицей
// решений имя стоит рядом с ней. strip — ширина подписи события в ряду вех: имя там одной строкой. brief — без
// подробностей: имя и плашки колонкой 4,8 d, у точки без номера; у события и триггера номер остаётся. Из модели — только
// справочники каналов: после правки у прежних узлов те же пропсы, и их подписи не перерисовываются.
export function NodeLabel({
  node,
  channels,
  channelInfo,
  strip,
  marks,
  glow,
  quiet = false,
  spare = false,
  brief = false,
}: {
  node: XpmNode
  channels: Model['channels']
  channelInfo: Model['channelInfo']
  strip: number | null
  // Каналы, которые горят при выборе узла, или — при quiet — тихие знаки его «Входа» и «Выхода» без подробностей.
  marks?: ChannelMarks | undefined
  // Каналы, плашки которых горят под фильтром по каналам.
  glow?: ReadonlySet<string> | undefined
  quiet?: boolean
  // Для замера: с местом под временные плашки, чтобы при выборе точки карта не прыгала.
  spare?: boolean
  brief?: boolean
}) {
  const maxWidth = strip ?? WIDTH
  const notes = brief ? [] : [node.note ?? '', signalSource(node)].filter(Boolean)
  const sections = brief ? [] : blockSections(node, channels)
  const plates = {
    known: channelInfo,
    words: channelWords(channelInfo.values(), channelsOf(node.channels, channelInfo)),
  }
  return (
    <div className={brief ? 'xpm-label xpm-brief' : 'xpm-label'}>
      {hasAnswers(node) ? <Question node={node} /> : <Name node={node} line={strip !== null} />}
      <ChannelRow chips={chipsOf(node, channelInfo, marks, spare)} glow={glow} quiet={quiet} />
      {keyed(notes, String).map(({ key, item }) => (
        <div key={key} className="xpm-dim" style={{ maxWidth }}>
          {item}
        </div>
      ))}
      {sections.length > 0 && (
        <div className="xpm-block" style={{ maxWidth }}>
          {keyed(sections, ({ title }) => title).map(({ key, item }) => (
            <Section key={key} section={item} plates={plates} />
          ))}
        </div>
      )}
    </div>
  )
}

export const hasAnswers = (node: XpmNode) => node.type === 'trigger' && node.table !== undefined

// Карточка знака без подробностей — то, что с подробностями стоит под именем: имя, уточнение, каналы полными
// именами, разделы блока и источник сигнала.
export function NodeCardBody({ node, model }: { node: XpmNode; model: Model }) {
  const channels = channelsOf(node.channels, model.channelInfo)
  const plates = {
    known: model.channelInfo,
    words: channelWords(model.channelInfo.values(), channels),
  }
  const source = signalSource(node)
  return (
    <>
      <div className="xpm-card-head">
        <p className="xpm-card-name">{node.name}</p>
        {node.note && <p className="xpm-card-dim">{node.note}</p>}
      </div>
      {channels.length > 0 && (
        <div className="xpm-card-chips">
          {channels.map((channel) => (
            <span key={channel.id} className="xpm-card-chip">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={CHANNEL_ICONS[channelChip(channel).icon]} />
              </svg>
              {channel.name}
            </span>
          ))}
        </div>
      )}
      {keyed(blockSections(node, model.channels), ({ title }) => title).map(({ key, item }) => (
        <Section key={key} section={item} plates={plates} />
      ))}
      {source && <p className="xpm-card-dim">{source}</p>}
    </>
  )
}

// Плашка канала: side — горит ли она при выборе и чем, входом, выходом или обоими; extra — временная, канала нет
// среди каналов точки.
interface Chip {
  channel: Channel
  side: Side
  extra: boolean
}

type Side = '' | 'in' | 'out' | 'both'

const sideOf = (id: string, marks: ChannelMarks | undefined): Side => {
  if (!marks) return ''
  if (marks.in.has(id)) return marks.out.has(id) ? 'both' : 'in'
  return marks.out.has(id) ? 'out' : ''
}

// Плашки узла: свои каналы, а горящие каналы, которых среди своих нет, — временными в конце строки. В замере
// временные стоят всегда: место под них держится заранее.
function chipsOf(
  node: XpmNode,
  channelInfo: Model['channelInfo'],
  marks: ChannelMarks | undefined,
  spare: boolean,
): Chip[] {
  const own = channelsOf(node.channels, channelInfo)
  const ids = new Set(own.map(({ id }) => id))
  const lit = spare ? spareChannels(node) : [...(marks?.in ?? []), ...(marks?.out ?? [])]
  const extra = channelsOf(
    [...new Set(lit)].filter((id) => !ids.has(id)),
    channelInfo,
  )
  return [
    ...own.map((channel) => ({ channel, side: sideOf(channel.id, marks), extra: false })),
    ...extra.map((channel) => ({ channel, side: sideOf(channel.id, marks), extra: true })),
  ]
}

// Каналы узла — строкой плашек под именем, с переносом рядами. Чтецу их называет описание знака, поэтому строка скрыта.
function ChannelRow({
  chips,
  glow,
  quiet,
}: {
  chips: readonly Chip[]
  glow?: ReadonlySet<string> | undefined
  quiet: boolean
}) {
  if (chips.length === 0) return null
  return (
    <div className="xpm-chips" aria-hidden="true">
      {keyed(chips, ({ channel }) => channel.id).map(({ key, item }) => (
        <ChannelChip
          key={key}
          chip={item}
          glow={glow?.has(item.channel.id) ?? false}
          quiet={quiet}
        />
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

// Тихая плашка — цветом обычной, но со знаком «Вход» или «Выход»: направление видно и без выбора.
function ChannelChip({
  chip: { channel, side, extra },
  glow,
  quiet,
}: {
  chip: Chip
  glow: boolean
  quiet: boolean
}) {
  const { word, icon } = channelChip(channel)
  const title = { channel: channelTitle(channel) }
  return (
    <span
      className="xpm-chip"
      data-side={side || undefined}
      data-quiet={(quiet && side !== '') || undefined}
      data-extra={extra || undefined}
      data-flt={glow ? 'lit' : undefined}
      data-tip={TIPS[side].map((key) => t(key, title)).join('. ')}
    >
      <svg className="xpm-chip-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d={side ? DIRECTION_SIGNS[side] : CHANNEL_ICONS[icon]} />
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
  const chips = chipsOf(node, model.channelInfo, marks, false)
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

// Узел на карте называют по имени: номер и код узла — в данных и адресе, читать карту они мешают.
function Name({ node, line = false }: { node: XpmNode; line?: boolean }) {
  return <div className={line ? 'xpm-name xpm-name-line' : 'xpm-name'}>{node.name}</div>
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

// Плашки в блоке (MapChannel): канал пункта «Входа» и «Выхода» — со знаком направления, каналы в тексте действия — без
// знака; в остальных разделах канал — словом.
interface Plates {
  known: ReadonlyMap<string, Channel>
  // Что ищут в тексте действия: имена каналов карты и слова каналов точки.
  words: readonly ChannelWord[]
}

const SIDE_OF: Readonly<Record<string, 'in' | 'out'>> = { [PLATED.in]: 'in', [PLATED.out]: 'out' }

// Пункты «Действий» идут по порядку — с номерами, а чтецу нумерованным списком; в остальных разделах номеров нет.
function Section({ section, plates }: { section: BlockSection; plates: Plates }) {
  const { title, items = [], barriers = [], table } = section
  const side = SIDE_OF[title]
  const steps = title === PLATED.actions
  const words = steps ? plates.words : []
  const tip = sectionTip(title)
  const Item = steps ? 'li' : 'div'
  const lines = keyed(items, ({ text }) => text).map(({ key, item }) => (
    <Item key={key} className="xpm-item">
      <ItemText item={item} side={side} known={plates.known} words={words} />
    </Item>
  ))
  return (
    <div className="xpm-section">
      {/* подсказка — у слова заголовка, а не над всей шириной блока */}
      <div>
        <span className="xpm-section-title" data-tip={tip ? t(tip) : undefined}>
          {title}
        </span>
      </div>
      {steps ? <ol className="xpm-steps">{lines}</ol> : lines}
      {keyed(barriers, ({ text }) => text).map(({ key, item: { text, basis, remedies } }) => (
        <div key={key} className="xpm-barrier">
          {text}
          {basis && <span className="xpm-mark">({basis})</span>}
          {keyed(remedies, (remedy) => remedy.text).map((remedy) => (
            <div key={remedy.key} className="xpm-remedy">
              <ItemText item={remedy.item} known={plates.known} words={[]} />
            </div>
          ))}
        </div>
      ))}
      {table && <Table className="xpm-table" rows={table} column="minmax(min-content, auto)" />}
    </div>
  )
}

const SIDE_TIPS = {
  in: 'karta.karta-processa.node-channel-in.tooltip',
  out: 'karta.karta-processa.node-channel-out.tooltip',
} as const satisfies Record<'in' | 'out', TextKey>

function ItemText({
  item: { channel, text, thing, tag },
  side,
  known,
  words,
}: {
  item: BlockItem
  side?: 'in' | 'out' | undefined
  known: ReadonlyMap<string, Channel>
  words: readonly ChannelWord[]
}) {
  const plate = side && channel ? { side, via: channelByRef(channel, known) } : null
  return (
    <>
      {plate ? (
        <>
          <ChannelPlate
            word={channelChip(plate.via).word}
            side={plate.side}
            tip={t(SIDE_TIPS[plate.side], { channel: channelTitle(plate.via) })}
          />{' '}
        </>
      ) : (
        channel && <span className="xpm-dim">{channel}: </span>
      )}
      {keyed(channelParts(text, words), (part) => part.text).map(({ key, item: part }) =>
        part.channel ? (
          <ChannelPlate
            key={key}
            word={part.text}
            tip={t('karta.karta-processa.node-channel.tooltip', {
              channel: channelTitle(part.channel),
            })}
          />
        ) : (
          <Fragment key={key}>{part.text}</Fragment>
        ),
      )}
      {thing && <span className="xpm-mark">вещь</span>}
      {tag && (
        <span
          className="xpm-tag"
          data-status={tag}
          data-tip={t('karta.karta-processa.block-means-status.tooltip', {
            status: MEANS_STATUS[tag] ?? 'other',
          })}
        >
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

// Подпись зоны: имя и пояснение; без подробностей — только имя.
export function ZoneText({
  zone,
  width,
  brief = false,
}: {
  zone: Zone
  width: number
  brief?: boolean
}) {
  return (
    <div className="xpm-zone-text" style={{ maxWidth: width }}>
      <span className="xpm-zone-title">
        {zone.kind === 'серая зона' ? 'Серая зона' : 'Белое пятно'}
      </span>
      {zone.note && !brief && <span>{zone.note}</span>}
    </div>
  )
}

// Подпись линии; у ветки триггера — курсивом: она стоит у самой вершины ромба.
export function LineText({ wire, model }: { wire: Wire; model: Model }) {
  const branch = wire.kind === 'flow' && nodeOf(model, wire.from).type === 'trigger'
  return <span className={branch ? 'xpm-branch' : 'xpm-line-text'}>{wire.label}</span>
}

// Задержка на линии: время и причина; без подробностей — только время.
export function DelayText({ wire, brief = false }: { wire: Wire; brief?: boolean }) {
  return (
    <div className="xpm-delay">
      <div>{wire.delay?.time}</div>
      {wire.delay?.reason && !brief && <div className="xpm-dim">{wire.delay.reason}</div>}
    </div>
  )
}

export function ChannelText({ wire, channels }: { wire: Wire; channels: Channels }) {
  return <span className="xpm-line-text xpm-dim">{channels.get(wire.channel) ?? wire.channel}</span>
}
