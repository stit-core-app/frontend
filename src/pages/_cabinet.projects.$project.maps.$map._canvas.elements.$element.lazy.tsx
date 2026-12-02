import { useQuery } from '@tanstack/react-query'
import { createLazyFileRoute, useNavigate } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import { flushSync } from 'react-dom'
import {
  type BlockGroup,
  type BlockItem,
  blockGroups,
  type DecisionTable,
  elementAt,
  type ListKey,
  type MapElement,
  type PropertyKey,
  propertiesOf,
  refsOf,
  type XpmMap,
  xpmMapQueryOptions,
} from '@/entities/xpm-map'
import { cn, keyed, type MessageValues, message } from '@/shared/lib'
import { Accordion } from '@/shared/ui/accordion'
import { DescriptionList } from '@/shared/ui/description-list'
import { SidePanel } from '@/shared/ui/side-panel'

export const Route = createLazyFileRoute(
  '/_cabinet/projects/$project/maps/$map/_canvas/elements/$element',
)({
  component: ElementPage,
})

// Строки панели элемента из реестра текстов кабинета (screens/web/texts.md стратегии) — по их ключам.
const TEXTS = {
  'karta.element.panel.section-title': 'Элемент карты',
  'karta.element.kind.caption':
    '{kind, select, point {Ключевая точка} lane {Дорожка} trigger {Триггер} event {Событие} link {Линия} barrier {Барьер} stage {Этап} zone {Серая зона} blank {Белое пятно} corridor {Коридор} map {Табличка карты} other {Элемент карты}}',
  'karta.element.not-found.section-title': 'Элемента нет на карте',
  'karta.element.not-found.body': 'Возможно, в адресе опечатка',
  'karta.element.no-links.empty':
    'Здесь появятся связи элемента с другими методами и частями стратегии',
  'karta.podrobnosti-elementa.content.aria': 'Подробности элемента',
  'karta.podrobnosti-elementa.width.aria': 'Ширина панели',
  'karta.podrobnosti-elementa.width.tooltip':
    'Потяните, чтобы изменить ширину. Двойное нажатие вернёт обычную',
  'karta.podrobnosti-elementa.open-lane.tooltip': 'Открыть дорожку',
  'karta.podrobnosti-elementa.open-lane.aria': 'Открыть дорожку: {name}',
  'karta.podrobnosti-elementa.properties-jump.tooltip': 'Свойства: {count}',
  'karta.podrobnosti-elementa.properties.section-title': 'Свойства',
  'karta.podrobnosti-elementa.row.label': 'Ряд',
  'karta.podrobnosti-elementa.joint.label': 'Ещё участвуют',
  'karta.podrobnosti-elementa.flag-on.caption': 'да',
  'karta.svyazi-s-metodami.title.section-title': 'Связи с методами: {count}',
  'karta.blok-pod-tochkoj.title.section-title': 'Блок под точкой',
  'karta.blok-pod-tochkoj.in.label': 'Вход',
  'karta.blok-pod-tochkoj.actions.label': 'Действия',
  'karta.blok-pod-tochkoj.barriers.label': 'Барьеры',
  'karta.blok-pod-tochkoj.means.label': 'Средства',
  'karta.blok-pod-tochkoj.out.label': 'Выход',
  'karta.blok-pod-tochkoj.table.label': 'Таблица решений',
  'karta.blok-pod-tochkoj.table-verdict.label': 'Вердикт',
  'karta.blok-pod-tochkoj.table-to.label': 'Куда',
  'karta.blok-pod-tochkoj.feelings.label': 'Чувства',
  'karta.blok-pod-tochkoj.insights.label': 'Инсайты',
  'karta.blok-pod-tochkoj.ideas.label': 'Идеи',
  'karta.blok-pod-tochkoj.thoughts.label': 'Мысли',
  'karta.blok-pod-tochkoj.barrier-basis.label': 'Основа',
  'karta.blok-pod-tochkoj.remedies.label': 'Средства снятия',
  'karta.blok-pod-tochkoj.mark-exists.label': 'Есть',
  'karta.blok-pod-tochkoj.mark-building.label': 'Строим',
  'karta.blok-pod-tochkoj.mark-candidate.label': 'Кандидат',
  'karta.blok-pod-tochkoj.item-thing.caption': 'вещь',
  'karta.pravka-karty.point-lane.label': 'Дорожка',
  'karta.pravka-karty.point-basis.label': 'Основание',
  'karta.pravka-karty.point-edge.label': 'Граница',
  'karta.pravka-karty.point-optional.label': 'Опциональная',
  'karta.pravka-karty.point-condition.label': 'Когда бывает',
  'karta.pravka-karty.point-control.label': 'Вне контроля',
  'karta.pravka-karty.point-control-reason.label': 'Почему вне контроля',
  'karta.pravka-karty.point-wip.label': 'В разработке',
  'karta.pravka-karty.point-note.label': 'Уточнение',
  'karta.pravka-karty.event-role.label': 'Назначение',
  'karta.pravka-karty.event-attach.label': 'Точка вехи',
  'karta.pravka-karty.event-source.label': 'Система-источник',
  'karta.pravka-karty.event-code.label': 'Код сигнала',
  'karta.pravka-karty.lane-kind.label': 'Актор или агент',
  'karta.pravka-karty.lane-form.label': 'Человек или машина',
  'karta.pravka-karty.lane-external.label': 'Внешний участник',
  'karta.pravka-karty.lane-rows.label': 'Ряды',
} as const

type TextKey = keyof typeof TEXTS
const say = (key: TextKey, values?: MessageValues) => message(TEXTS[key], values)

const PROPERTY: Record<PropertyKey, TextKey> = {
  lane: 'karta.pravka-karty.point-lane.label',
  row: 'karta.podrobnosti-elementa.row.label',
  basis: 'karta.pravka-karty.point-basis.label',
  edge: 'karta.pravka-karty.point-edge.label',
  optional: 'karta.pravka-karty.point-optional.label',
  condition: 'karta.pravka-karty.point-condition.label',
  control: 'karta.pravka-karty.point-control.label',
  'control-reason': 'karta.pravka-karty.point-control-reason.label',
  wip: 'karta.pravka-karty.point-wip.label',
  joint: 'karta.podrobnosti-elementa.joint.label',
  role: 'karta.pravka-karty.event-role.label',
  attach: 'karta.pravka-karty.event-attach.label',
  source: 'karta.pravka-karty.event-source.label',
  code: 'karta.pravka-karty.event-code.label',
  note: 'karta.pravka-karty.point-note.label',
  'lane-kind': 'karta.pravka-karty.lane-kind.label',
  'lane-form': 'karta.pravka-karty.lane-form.label',
  'lane-external': 'karta.pravka-karty.lane-external.label',
  'lane-rows': 'karta.pravka-karty.lane-rows.label',
}

const GROUP: Record<ListKey | 'barriers' | 'table', TextKey> = {
  in: 'karta.blok-pod-tochkoj.in.label',
  actions: 'karta.blok-pod-tochkoj.actions.label',
  table: 'karta.blok-pod-tochkoj.table.label',
  barriers: 'karta.blok-pod-tochkoj.barriers.label',
  means: 'karta.blok-pod-tochkoj.means.label',
  out: 'karta.blok-pod-tochkoj.out.label',
  thoughts: 'karta.blok-pod-tochkoj.thoughts.label',
  feelings: 'karta.blok-pod-tochkoj.feelings.label',
  insights: 'karta.blok-pod-tochkoj.insights.label',
  ideas: 'karta.blok-pod-tochkoj.ideas.label',
}

const MARK: Record<string, TextKey> = {
  есть: 'karta.blok-pod-tochkoj.mark-exists.label',
  строим: 'karta.blok-pod-tochkoj.mark-building.label',
  кандидат: 'karta.blok-pod-tochkoj.mark-candidate.label',
}

// Значки подразделов блока и разделов панели: пути 24 × 24 со штрихом 2.
const ICON = {
  block:
    'M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2zM4 16a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z',
  props:
    'M12 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M4 6l8 0M16 6l4 0M6 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M4 12l2 0M10 12l10 0M15 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M4 18l11 0M19 18l1 0',
  links:
    'M9 15l6 -6M11 6l.463 -.536a5 5 0 0 1 7.071 7.072l-.534 .464M13 18l-.397 .534a5.068 5.068 0 0 1 -7.127 0a4.972 4.972 0 0 1 0 -7.071l.524 -.463',
  in: 'M14 12l-10 0M14 12l-4 4M14 12l-4 -4M20 4l0 16',
  out: 'M20 12l-10 0M20 12l-4 4M20 12l-4 -4M4 4l0 16',
  actions: 'M7 4v16l13 -8z',
  table:
    'M3 5a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2zM3 10h18M10 3v18',
  barriers: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M5.7 5.7l12.6 12.6',
  means: 'M7 10h3v-3l-3.5 -3.5a6 6 0 0 1 8 8l6 6a2 2 0 0 1 -3 3l-6 -6a6 6 0 0 1 -8 -8l3.5 3.5',
  thoughts:
    'M8 9h8M8 13h6M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-5l-5 3v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3h12z',
  feelings: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M9 10l.01 0M15 10l.01 0M9.5 15a3.5 3.5 0 0 0 5 0',
  insights:
    'M3 12h1m8 -9v1m8 8h1m-15.4 -6.4l.7 .7m12.1 -.7l-.7 .7M9 16a5 5 0 1 1 6 0a3.5 3.5 0 0 0 -1 3a2 2 0 0 1 -4 0a3.5 3.5 0 0 0 -1 -3M9.7 17l4.6 0',
  ideas:
    'M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873z',
  own: 'M5 5a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2zM9 7l6 0M9 11l6 0M9 15l4 0',
  person: 'M9 7a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M5 21c0-3.87 3.13-7 7-7s7 3.13 7 7',
  machine:
    'M3 6a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v7a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2zM12 15v5M8 20h8',
} as const

type Section = 'block' | 'props' | 'links'

function ElementPage() {
  const { element } = Route.useParams()
  // Другой элемент всегда открывает панель, даже если прежнюю скрыли.
  return <ElementPanel key={element} address={element} />
}

function ElementPanel({ address }: { address: string }) {
  const [open, setOpen] = useState(true)
  // Второстепенное сначала свёрнуто: связи с методами.
  const [shut, setShut] = useState<ReadonlySet<Section>>(new Set(['links']))
  const { project, map } = Route.useParams()
  const navigate = useNavigate()
  const { data } = useQuery({ ...xpmMapQueryOptions(project, map), enabled: false })
  const content = data?.content
  const element = content ? elementAt(content, address) : null

  const panel = (title: string, head: ReactNode, body: ReactNode) => (
    <SidePanel
      label={say('karta.element.panel.section-title')}
      title={title}
      head={head}
      bodyLabel={say('karta.podrobnosti-elementa.content.aria')}
      resize={{
        label: say('karta.podrobnosti-elementa.width.aria'),
        tip: say('karta.podrobnosti-elementa.width.tooltip'),
      }}
      open={open}
      onOpenChange={setOpen}
    >
      {body}
    </SidePanel>
  )

  if (!content || !element) {
    const title = say('karta.element.not-found.section-title')
    return panel(
      title,
      <Head>
        <h2 className="m-0 text-section">{title}</h2>
      </Head>,
      <p className="m-0 px-4 text-body text-secondary">{say('karta.element.not-found.body')}</p>,
    )
  }

  const opened = (section: Section) => !shut.has(section)
  const toggle = (section: Section, next: boolean) => {
    const rest = new Set(shut)
    if (next) rest.delete(section)
    else rest.add(section)
    setShut(rest)
  }
  // Переход к разделу раскрывает его, и тело прокручивается к нему.
  const jump = (section: Section) => {
    flushSync(() => toggle(section, true))
    document.getElementById(`element-${section}`)?.scrollIntoView({ block: 'start' })
  }
  const toLane = (lane: string) =>
    void navigate({
      to: '/projects/$project/maps/$map/elements/$element',
      params: { project, map, element: `lane-${lane}` },
    })

  const properties = propertiesOf(element, content)
  const refs = refsOf(element)
  const name = element.kind === 'lane' ? element.lane.name : element.node.name
  const number = element.kind === 'lane' ? '' : element.node.id

  const head = (
    <Head>
      <p className="m-0 text-caption text-secondary">
        {say('karta.element.kind.caption', { kind: element.kind })}
      </p>
      <div className="flex items-center gap-2 min-w-0">
        <Paper element={element} map={content} />
        {/* Имя и номер — как у знака на карте: «Имя, номер». */}
        <h2
          aria-label={number ? `${name}, ${number}` : undefined}
          className="flex flex-1 items-baseline gap-2 min-w-0 m-0 text-section"
        >
          <span className="flex-1 min-w-0 [overflow-wrap:anywhere]">{name}</span>
          {number && <span className="flex-none text-body text-secondary">{number}</span>}
        </h2>
      </div>
      <div className="flex items-center gap-1 min-w-0">
        {element.kind !== 'lane' && element.lane && (
          <button
            type="button"
            aria-label={say('karta.podrobnosti-elementa.open-lane.aria', {
              name: element.lane.name,
            })}
            title={say('karta.podrobnosti-elementa.open-lane.tooltip')}
            onClick={() => toLane(element.node.lane)}
            className={cn(LINK, 'min-w-0 -ml-1 px-1')}
          >
            <Tile lane={element.lane} map={content} />
            <span className="truncate">{element.lane.name}</span>
          </button>
        )}
        <span className="flex-1" />
        <Jump
          icon={ICON.props}
          count={properties.length}
          label={say('karta.podrobnosti-elementa.properties-jump.tooltip', {
            count: properties.length,
          })}
          onClick={() => jump('props')}
        />
        <Jump
          icon={ICON.links}
          count={refs.length}
          label={say('karta.svyazi-s-metodami.title.section-title', { count: refs.length })}
          onClick={() => jump('links')}
        />
      </div>
    </Head>
  )

  const section = (key: Section, title: string, icon: string, children: ReactNode) => (
    <Accordion
      id={`element-${key}`}
      title={title}
      icon={<Glyph d={icon} />}
      open={opened(key)}
      onOpenChange={(next) => toggle(key, next)}
    >
      {children}
    </Accordion>
  )

  return panel(
    name,
    head,
    <>
      {element.kind === 'point' &&
        section(
          'block',
          say('karta.blok-pod-tochkoj.title.section-title'),
          ICON.block,
          <Block groups={blockGroups(element.node, content)} />,
        )}
      {section(
        'props',
        say('karta.podrobnosti-elementa.properties.section-title'),
        ICON.props,
        <Properties element={element} map={content} />,
      )}
      {section(
        'links',
        say('karta.svyazi-s-metodami.title.section-title', { count: refs.length }),
        ICON.links,
        <Links element={element} />,
      )}
    </>,
  )
}

const LINK =
  'inline-flex items-center gap-2 h-control rounded-control border-0 bg-transparent text-label text-primary cursor-pointer hover:bg-control-hover active:bg-control-active active:transition-none'

// Шапка элемента: справа сверху место под «Скрыть панель».
function Head({ children }: { children: ReactNode }) {
  return (
    <div className="flex-none flex flex-col gap-2 pt-6 pb-4 pl-4 pr-4 [&>:first-child]:pr-12">
      {children}
    </div>
  )
}

function Glyph({ d, size = 16 }: { d: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  )
}

function Jump({
  icon,
  count,
  label,
  onClick,
}: {
  icon: string
  count: number
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(LINK, 'px-1.5')}
    >
      <span className="text-icon-subtle">
        <Glyph d={icon} size={14} />
      </span>
      <span aria-hidden="true" className="tabular-nums">
        {count}
      </span>
    </button>
  )
}

// Знак элемента на бумаге карты: в цветах карты, как на полотне.
function Paper({ element, map }: { element: MapElement; map: XpmMap }) {
  if (element.kind === 'lane') return <Tile lane={element.lane} map={map} large />
  const { node } = element
  const hollow = node.control === 'вне контроля'
  return (
    <span className="flex flex-none items-center justify-center size-control rounded-control bg-(--map-paper) text-(--map-ink)">
      <svg width="16" height="16" viewBox="-1 -1 2 2" aria-hidden="true">
        {node.type === 'point' ? (
          <circle
            r={hollow ? 0.8 : 0.9}
            fill={hollow ? 'none' : 'currentColor'}
            stroke="currentColor"
            strokeWidth={hollow ? 0.2 : 0}
          />
        ) : (
          <path
            d="M0 -0.9L0.9 0L0 0.9L-0.9 0Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="0.2"
          />
        )}
      </svg>
    </span>
  )
}

// Плитка дорожки — её тон на карте и человек или машина.
function Tile({
  lane,
  map,
  large = false,
}: {
  lane: MapElement['lane']
  map: XpmMap
  large?: boolean
}) {
  const index = Math.max(
    0,
    map.lanes.findIndex((item) => item.id === lane?.id),
  )
  return (
    <span
      style={{ background: `var(--map-lane-${(index % 6) + 1})` }}
      className={cn(
        'flex flex-none items-center justify-center rounded-tag text-(--map-ink)',
        large ? 'size-control' : 'size-icon-md',
      )}
    >
      <Glyph d={lane?.form === 'машина' ? ICON.machine : ICON.person} size={large ? 16 : 14} />
    </span>
  )
}

function Block({ groups }: { groups: BlockGroup[] }) {
  return (
    <div className="flex flex-col">
      {groups.map((group, index) => (
        <section
          key={group.key === 'own' ? `own-${group.title}` : group.key}
          className={cn('flex flex-col gap-1', index > 0 && 'mt-2 pt-1.5 border-t border-subtle')}
        >
          <h4 className="flex items-center gap-2 m-0 min-h-control text-label text-section-head">
            <span className="flex flex-none justify-center w-icon-md text-icon-subtle">
              <Glyph d={group.key === 'own' ? ICON.own : ICON[group.key]} size={14} />
            </span>
            {group.key === 'own' ? group.title : say(GROUP[group.key])}
          </h4>
          <div className="pl-7">
            <GroupBody group={group} />
          </div>
        </section>
      ))}
    </div>
  )
}

function GroupBody({ group }: { group: BlockGroup }) {
  if (group.key === 'table') return <Table table={group.table} />
  if (group.key === 'barriers') {
    return (
      <ul className="flex flex-col gap-2 m-0 p-0 list-none">
        {keyed(group.barriers, (barrier) => barrier.text).map(({ key, item }) => (
          <li key={key} className="flex flex-col gap-1">
            <span className="text-body text-primary">{item.text}</span>
            {item.basis && (
              <span className="text-caption text-secondary">
                {say('karta.blok-pod-tochkoj.barrier-basis.label')}: {item.basis}
              </span>
            )}
            {item.remedies.length > 0 && (
              <>
                <span className="text-caption text-secondary">
                  {say('karta.blok-pod-tochkoj.remedies.label')}
                </span>
                <Items items={item.remedies} />
              </>
            )}
          </li>
        ))}
      </ul>
    )
  }
  return <Items items={group.items} />
}

function Items({ items }: { items: BlockItem[] }) {
  return (
    <ul className="flex flex-col gap-1 m-0 p-0 list-none">
      {keyed(items, (item) => item.text).map(({ key, item }) => {
        const mark = MARK[item.status]
        return (
          <li key={key} className="text-body text-primary [overflow-wrap:anywhere]">
            {item.channel && <span className="text-secondary">{item.channel}: </span>}
            <span>{item.text}</span>
            {item.thing && (
              <span className="text-secondary">
                {' '}
                {say('karta.blok-pod-tochkoj.item-thing.caption')}
              </span>
            )}
            {mark && <span className="text-secondary">, {say(mark).toLowerCase()}</span>}
          </li>
        )
      })}
    </ul>
  )
}

function Table({ table }: { table: DecisionTable }) {
  const head =
    table.last === null
      ? table.columns
      : [
          ...table.columns,
          say(
            table.last === 'to'
              ? 'karta.blok-pod-tochkoj.table-to.label'
              : 'karta.blok-pod-tochkoj.table-verdict.label',
          ),
        ]
  return (
    <table className="w-full border-collapse text-body text-left">
      <thead>
        <tr>
          {keyed(head, (cell) => cell).map(({ key, item }) => (
            <th key={key} scope="col" className="py-1 pr-3 text-caption text-secondary font-normal">
              {item}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {keyed(table.rows, (row) => row.join('|')).map(({ key, item }) => (
          <tr key={key}>
            {keyed(item, (cell) => cell).map((cell) => (
              <td key={cell.key} className="py-1 pr-3 align-top text-primary">
                {cell.item}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Properties({ element, map }: { element: MapElement; map: XpmMap }) {
  const pairs = propertiesOf(element, map).map(({ key, value }) => ({
    label: say(PROPERTY[key]),
    value: value === true ? say('karta.podrobnosti-elementa.flag-on.caption') : value,
  }))
  const table =
    element.kind === 'trigger'
      ? blockGroups(element.node, map).find((group) => group.key === 'table')
      : undefined
  return (
    <div className="flex flex-col gap-4">
      <DescriptionList layout="row" items={pairs} />
      {table?.key === 'table' && (
        <section className="flex flex-col gap-1">
          <h4 className="m-0 text-label text-section-head">
            {say('karta.blok-pod-tochkoj.table.label')}
          </h4>
          <Table table={table.table} />
        </section>
      )}
    </div>
  )
}

function Links({ element }: { element: MapElement }) {
  const refs = refsOf(element)
  if (refs.length === 0) {
    return <p className="m-0 text-body text-secondary">{say('karta.element.no-links.empty')}</p>
  }
  return (
    <ul className="flex flex-col gap-3 m-0 p-0 list-none">
      {keyed(refs, (ref) => `${ref.rel} ${ref.ref}`).map(({ key, item }) => (
        <li key={key} className="flex flex-col gap-0.5">
          <span className="text-body text-primary [overflow-wrap:anywhere]">{item.ref}</span>
          <span className="text-caption text-secondary">{item.rel}</span>
          {item.why && <span className="text-body text-primary">{item.why}</span>}
        </li>
      ))}
    </ul>
  )
}
