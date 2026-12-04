import { useQuery } from '@tanstack/react-query'
import { createLazyFileRoute, useNavigate } from '@tanstack/react-router'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { mapCommentsQueryOptions, openCount, threadsAt } from '@/entities/comment'
import { projectQueryOptions } from '@/entities/project'
import {
  type BlockGroup,
  type BlockItem,
  blockGroups,
  corridorAt,
  type DecisionTable,
  elementAt,
  elementRef,
  GROUP_LABEL,
  type LineRow,
  laneContacts,
  linesOf,
  type MapCorridor,
  type MapElement,
  type NodeLines,
  PROPERTY_LABEL,
  propertiesOf,
  refsOf,
  useMapChange,
  type XpmLane,
  type XpmLink,
  type XpmMap,
  type XpmNode,
  xpmMapQueryOptions,
  zoneAt,
} from '@/entities/xpm-map'
import {
  BlockEdit,
  choiceOptions,
  type EditableProperty,
  ElementMenu,
  fieldsOf,
  isSwitchProperty,
  isTextProperty,
  NameField,
  type PlainSection,
  PropertyField,
  PropertySelect,
  PropertySwitch,
  switchDraft,
  Unfilled,
  useMapEdit,
  usePickNode,
  useRemoveKey,
  useRemoveLink,
  useRemoveNode,
} from '@/features/element-edit'
import {
  type CommentHome,
  commentHome,
  ElementComments,
  focusCommentField,
  useCommentsUi,
} from '@/features/map-comments'
import { type TextKey, t } from '@/shared/i18n'
import { cn, invariant, keyed, useEscape } from '@/shared/lib'
import { Accordion } from '@/shared/ui/accordion'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { DescriptionList } from '@/shared/ui/description-list'
import { TextLink } from '@/shared/ui/link'
import { SidePanel } from '@/shared/ui/side-panel'
import { showToast } from '@/shared/ui/toast'
import { corridorWords, lightLine, nodeOrder } from '@/widgets/xpm-canvas'
import {
  BackToList,
  ChangeCollision,
  type Collision,
  type CollisionResult,
  ZonePanel,
} from '@/widgets/xpm-side-views'

export const Route = createLazyFileRoute(
  '/_cabinet/projects/$project/maps/$map/_canvas/elements/$element',
)({
  component: ElementPage,
})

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
  channels:
    'M3 19a2 2 0 1 0 4 0a2 2 0 0 0 -4 0M19 7a2 2 0 1 0 0 -4a2 2 0 0 0 0 4zM11 19h5.5a3.5 3.5 0 0 0 0 -7h-8a3.5 3.5 0 0 1 0 -7h4.5',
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
  lines: 'M4 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M16 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M7.5 16.5l9 -9',
  points:
    'M5 6a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M5 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M5 18a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M10 6h9M10 12h9M10 18h9',
  delay: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M12 7v5l3 3',
  person: 'M9 7a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M5 21c0-3.87 3.13-7 7-7s7 3.13 7 7',
  notes:
    'M8 9h8M8 13h6M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-5l-5 3v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3h12z',
  machine:
    'M3 6a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v7a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2zM12 15v5M8 20h8',
  corridor: 'M5 4v16M19 4v16M12 8l4 4l-4 4l-4 -4z',
} as const

type Section = 'block' | 'lines' | 'props' | 'points' | 'links' | 'notes'

const BLOCK_TITLE: Record<'point' | 'event' | 'trigger', TextKey> = {
  point: 'karta.blok-pod-tochkoj.title.section-title',
  event: 'karta.blok-pod-tochkoj.title-event.section-title',
  trigger: 'karta.blok-pod-tochkoj.title-trigger.section-title',
}

const LINE_GROUPS = [
  ['from', 'karta.podrobnosti-elementa.lines-from.label'],
  ['to', 'karta.podrobnosti-elementa.lines-to.label'],
  ['contact', 'karta.podrobnosti-elementa.lines-contact.label'],
] as const satisfies readonly (readonly [keyof NodeLines, TextKey])[]

type Open = (address: string) => void

// Выбор в столкновении: какое и что выбрали.
interface Choice {
  collision: Collision
  result: CollisionResult
}

// Адрес элемента в правках карты: у узла — его вид, у линии id — её концы через «>».
function refOf(map: string, element: MapElement): string {
  if (element.kind === 'lane') return elementRef(map, 'lane', element.lane.id)
  if (element.kind === 'link')
    return elementRef(map, 'link', `${element.link.from}>${element.link.to}`)
  return elementRef(map, element.node.type, element.node.id)
}

function ElementPage() {
  const { element } = Route.useParams()
  // Другой элемент всегда открывает панель, даже если прежнюю скрыли. У зоны своей панели элемента нет: её адрес
  // открывает разбор зоны.
  if (element.startsWith('zone-')) return <ZonePage key={element} address={element} />
  if (element.startsWith('corridor-')) return <CorridorPage key={element} address={element} />
  return <ElementPanel key={element} address={element} />
}

function CorridorPage({ address }: { address: string }) {
  const { project, map } = Route.useParams()
  const { data } = useQuery({ ...xpmMapQueryOptions(project, map), enabled: false })
  const found = data ? corridorAt(data.content, address) : null
  if (!data || !found) return <ElementPanel address={address} />
  return <CorridorPanel map={data.content} found={found} />
}

// Панель коридора: вид, «от «…» до «…»» и свойства — событие внутри, начало, конец и уточнение; события — ссылками.
function CorridorPanel({ map: content, found }: { map: XpmMap; found: MapCorridor }) {
  const [open, setOpen] = useState(true)
  const { project, map } = Route.useParams()
  const navigate = useNavigate()
  useEscape(
    'selection',
    () => void navigate({ to: '/projects/$project/maps/$map', params: { project, map } }),
  )
  const go: Open = (next) =>
    void navigate({
      to: '/projects/$project/maps/$map/elements/$element',
      params: { project, map, element: next },
    })
  const { corridor } = found
  const title = t('karta.element.corridor-title.caption', corridorWords(content, corridor.id))
  const event = (node: XpmNode | undefined, id: string) =>
    node ? (
      <button
        type="button"
        onClick={() => go(`${node.type}-${node.id}`)}
        className={cn(LINK, 'min-w-0 -ml-1 px-1')}
      >
        <Sign node={node} />
        <span className="[overflow-wrap:anywhere]">{node.name}</span>
      </button>
    ) : (
      id
    )
  const items = [
    {
      label: t('karta.pravka-karty.corridor-event.label'),
      value: event(found.event, corridor.event),
    },
    {
      label: t('karta.pravka-karty.corridor-from.label'),
      value: event(found.from, corridor.from),
    },
    {
      label: t('karta.pravka-karty.corridor-to.label'),
      value:
        corridor.to === undefined ? (
          <span className="text-secondary">{t('karta.pravka-karty.corridor-to.hint')}</span>
        ) : (
          event(found.to, corridor.to)
        ),
    },
    { label: t('karta.pravka-karty.corridor-note.label'), value: corridor.note },
  ]
  return (
    <SidePanel
      label={t('karta.element.panel.section-title')}
      title={title}
      tabIcon={<Glyph d={ICON.corridor} size={16} />}
      head={
        <Head>
          <p className="m-0 text-caption text-secondary">
            {t('karta.element.kind.caption', { kind: 'corridor' })}
          </p>
          <h2 className="m-0 text-section [overflow-wrap:anywhere]">{title}</h2>
        </Head>
      }
      bodyLabel={t('karta.podrobnosti-elementa.content.aria')}
      resize={{
        label: t('karta.podrobnosti-elementa.width.aria'),
        tip: t('karta.podrobnosti-elementa.width.tooltip'),
      }}
      open={open}
      onOpenChange={setOpen}
      onEscape={() => setOpen(false)}
    >
      <div className="px-4">
        <DescriptionList layout="auto" items={items} />
      </div>
    </SidePanel>
  )
}

function ZonePage({ address }: { address: string }) {
  const { project, map } = Route.useParams()
  const navigate = useNavigate()
  const { data } = useQuery({ ...xpmMapQueryOptions(project, map), enabled: false })
  const zone = data ? zoneAt(data.content, address) : null
  if (!data || !zone) return <ElementPanel address={address} />
  return (
    <ZonePanel
      map={data.content}
      zone={zone}
      onOpen={(next) =>
        void navigate({
          to: '/projects/$project/maps/$map/elements/$element',
          params: { project, map, element: next },
        })
      }
      onClose={() =>
        void navigate({ to: '/projects/$project/maps/$map', params: { project, map } })
      }
    />
  )
}

function ElementPanel({ address }: { address: string }) {
  const [open, setOpen] = useState(true)
  const { project, map } = Route.useParams()
  // Второстепенное сначала свёрнуто: связи с методами и комментарии — их раскрывает строка списка комментариев карты.
  const [shut, setShut] = useState<ReadonlySet<Section>>(() => {
    const { target } = useCommentsUi.getState()
    const here =
      target?.where === `${project}/${map}` && target.home === addressHome(map, address)?.ref
    return new Set(here ? ['links'] : ['links', 'notes'])
  })
  const navigate = useNavigate()
  const { data } = useQuery({ ...xpmMapQueryOptions(project, map), enabled: false })
  const edit = useMapEdit()
  const { data: place } = useQuery(projectQueryOptions(project))
  const { data: comments } = useQuery(mapCommentsQueryOptions(project, map))
  // Esc по шагам: первый прячет панель — выбор и срез у знака остаются, второй снимает выбор, как на карте, и фокус
  // возвращается к знаку.
  const deselect = () =>
    void navigate({ to: '/projects/$project/maps/$map', params: { project, map } })
  useEscape('selection', deselect)
  // Панель закрыли, спрятали или она открыла другой элемент — подсветка линии от её строки гаснет: кнопка строки
  // уходит из-под указателя без события ухода.
  useEffect(() => () => lightLine(null), [])
  useEffect(() => {
    if (!open) lightLine(null)
  }, [open])
  const content = data?.content
  const element = content ? elementAt(content, address) : null
  const removeNode = useRemoveNode(element, deselect)
  const removeLink = useRemoveLink(element, content?.links, deselect)
  const remove = removeNode ?? removeLink
  const pick = usePickNode(element)
  useRemoveKey(remove)
  const change = useMapChange(project, map)
  // Ответ на столкновение: пока он записывается — его выбор; записан — итог стоит на месте, хотя среди неразобранных
  // столкновения уже нет; не записан — тот же выбор можно повторить.
  const [choice, setChoice] = useState<Choice | null>(null)
  const [answered, setAnswered] = useState<Choice | null>(null)
  const [refused, setRefused] = useState<Choice | null>(null)
  const choose = async (collision: Collision, result: CollisionResult) => {
    const next = { collision, result }
    setChoice(next)
    setRefused(null)
    const failure = await change.decide(collision.n, result === 'taken' ? 'confirm' : 'reject')
    setChoice(null)
    if (failure) {
      setRefused(next)
      return
    }
    setAnswered(next)
    if (result === 'kept') showToast(t('karta.element.collision-kept.toast'))
  }
  // Ветки только читают в архивном проекте и в папке только для чтения.
  const readOnly = place?.archived === true || data?.folder.access === 'read-only'
  const home = content && element ? commentHome(map, content, element) : addressHome(map, address)
  const threads = home && comments ? threadsAt(comments.threads, home.ref) : []
  // Карту только читают — раздел есть, только если у элемента уже есть ветки.
  const talk = home !== null && (!readOnly || threads.length > 0)
  const notes = (removed: boolean) =>
    home && (
      <ElementComments
        project={project}
        map={map}
        home={home}
        threads={threads}
        removed={removed}
        readOnly={readOnly}
      />
    )

  const panel = (title: string, head: ReactNode, body: ReactNode, tabIcon?: ReactNode) => (
    <SidePanel
      label={t('karta.element.panel.section-title')}
      title={title}
      tabIcon={tabIcon}
      head={head}
      bodyLabel={t('karta.podrobnosti-elementa.content.aria')}
      resize={{
        label: t('karta.podrobnosti-elementa.width.aria'),
        tip: t('karta.podrobnosti-elementa.width.tooltip'),
      }}
      open={open}
      onOpenChange={setOpen}
      onEscape={() => setOpen(false)}
    >
      {body}
    </SidePanel>
  )

  if (!content || !element) {
    const title = t('karta.element.not-found.section-title')
    // Элемента нет, а ветки у него остались: панель показывает только их — в них отвечают и их решают.
    return panel(
      title,
      <Head>
        <h2 className="m-0 text-section">{title}</h2>
      </Head>,
      <>
        <p className="m-0 px-4 text-body text-secondary">{t('karta.element.not-found.body')}</p>
        {threads.length > 0 && <div className="px-4 pt-4">{notes(true)}</div>}
      </>,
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
  const go: Open = (next) =>
    void navigate({
      to: '/projects/$project/maps/$map/elements/$element',
      params: { project, map, element: next },
    })

  // Столкновения у элемента — неразобранные и то, на которое только что ответили.
  const ref = refOf(map, element)
  const collisions = data.pending.filter(
    (entry) => entry.state === 'столкновение' && entry.refs.includes(ref),
  )
  const shown =
    answered && !collisions.some(({ n }) => n === answered.collision.n)
      ? [answered.collision, ...collisions]
      : collisions
  const conflict = (
    <>
      {refused && shown.some(({ n }) => n === refused.collision.n) && (
        <div className="px-4 pb-4">
          <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
            <p>{t('karta.element.error-action-panel.inline-message')}</p>
            <div className="mt-3">
              <Button onClick={() => void choose(refused.collision, refused.result)}>
                {t('karta.element.panel-retry.action')}
              </Button>
            </div>
          </Alert>
        </div>
      )}
      {shown.map((collision) => (
        <ChangeCollision
          key={collision.n}
          collision={collision}
          result={answered?.collision.n === collision.n ? answered.result : null}
          pending={choice?.collision.n === collision.n ? choice.result : null}
          onChoose={(result) => void choose(collision, result)}
        />
      ))}
    </>
  )

  const properties = propertiesOf(element, content)
  // Блок под узлом: у события и триггера — если в нём есть пункты; таблица решений триггера — в «Свойствах».
  const block =
    'node' in element
      ? blockGroups(element.node, content).filter(
          ({ key }) => element.kind !== 'trigger' || key !== 'table',
        )
      : []
  const refs = refsOf(element)
  const nameOf = (id: string) => content.nodes.find((node) => node.id === id)?.name ?? id
  // У линии своего имени нет: её называют концы — «откуда → куда».
  const name =
    element.kind === 'lane'
      ? element.lane.name
      : element.kind === 'link'
        ? `${nameOf(element.link.from)} → ${nameOf(element.link.to)}`
        : element.node.name
  const lines = 'node' in element ? linesOf(element.node.id, content) : null
  const lineCount = lines ? lines.from.length + lines.to.length + lines.contact.length : 0
  const points = element.kind === 'lane' ? lanePoints(element.lane.id, content) : []
  const contacts = element.kind === 'lane' ? laneContacts(element.lane.id, content) : []
  // Имя правят полем; заголовок остаётся для чтеца.
  const naming = element.kind !== 'link' && edit?.editable === true

  const head = (
    <Head>
      <div className="flex items-center gap-2 min-w-0">
        <p className="flex-1 m-0 text-caption text-secondary">
          {t('karta.element.kind.caption', { kind: element.kind })}
        </p>
        {remove && (
          <ElementMenu
            name={name}
            onConnect={pick?.connect}
            onMove={pick?.move}
            onRemove={() => void remove()}
          />
        )}
      </div>
      <div className="flex items-center gap-2 min-w-0">
        {element.kind === 'link' ? (
          <Ends link={element.link} map={content} onOpen={go} />
        ) : (
          <Paper element={element} map={content} />
        )}
        {/* Имя правят в поле рядом — заголовок тогда остаётся только для чтеца. */}
        <h2
          className={cn(
            'flex flex-1 items-baseline gap-2 min-w-0 m-0 text-section',
            naming && 'sr-only',
          )}
        >
          <span className="flex-1 min-w-0 [overflow-wrap:anywhere]">{name}</span>
        </h2>
        {naming && (
          <div className="flex-1 min-w-0">
            <NameField element={element} />
          </div>
        )}
      </div>
      {element.kind === 'lane' && element.lane.note && (
        <p className="m-0 text-body text-secondary [overflow-wrap:anywhere]">{element.lane.note}</p>
      )}
      {edit?.held && (
        <Alert tone="info" title={t('app.shell.alert-info.label')} role="status">
          <p>{t('karta.element.locked-panel.inline-message')}</p>
          <p>
            <TextLink to="/projects/$project/maps/$map/changes" params={{ project, map }}>
              {t('karta.element.locked-panel-open.link')}
            </TextLink>
          </p>
        </Alert>
      )}
      <div className="flex items-center gap-1 min-w-0">
        {'node' in element && element.lane && (
          <button
            type="button"
            aria-label={t('karta.podrobnosti-elementa.open-lane.aria', {
              name: element.lane.name,
            })}
            data-tip={t('karta.podrobnosti-elementa.open-lane.tooltip')}
            onClick={() => go(`lane-${element.node.lane}`)}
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
          label={t('karta.podrobnosti-elementa.properties-jump.tooltip', {
            count: properties.length,
          })}
          onClick={() => jump('props')}
        />
        {element.kind !== 'link' && (
          <Jump
            icon={ICON.links}
            count={refs.length}
            label={t('karta.svyazi-s-metodami.title.section-title', { count: refs.length })}
            onClick={() => jump('links')}
          />
        )}
        {talk && (
          <Jump
            icon={ICON.notes}
            count={openCount(threads)}
            label={t('karta.element.comment.action')}
            onClick={() => {
              jump('notes')
              focusCommentField()
            }}
          />
        )}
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
      {conflict}
      {element.kind === 'point' &&
        section(
          'block',
          t(BLOCK_TITLE.point),
          ICON.block,
          <PointBlock element={element} map={content} />,
        )}
      {(element.kind === 'event' || element.kind === 'trigger') &&
        block.length > 0 &&
        section('block', t(BLOCK_TITLE[element.kind]), ICON.block, <Block groups={block} />)}
      {lines &&
        section(
          'lines',
          t('karta.podrobnosti-elementa.lines.section-title', { count: lineCount }),
          ICON.lines,
          <Lines lines={lines} map={content} onOpen={go} />,
        )}
      {section(
        'props',
        t('karta.podrobnosti-elementa.properties.section-title'),
        ICON.props,
        <Properties element={element} map={content} />,
      )}
      {points.length + contacts.length > 0 &&
        section(
          'points',
          t('karta.podrobnosti-elementa.lane-points.section-title', { count: points.length }),
          ICON.points,
          <Points points={points} contacts={contacts} map={content} onOpen={go} />,
        )}
      {element.kind !== 'link' &&
        section(
          'links',
          t('karta.svyazi-s-metodami.title.section-title', { count: refs.length }),
          ICON.links,
          <Links element={element} />,
        )}
      {talk &&
        section(
          'notes',
          t('karta.kommentarii-elementa.title.section-title', { count: threads.length }),
          ICON.notes,
          notes(false),
        )}
    </>,
    <TabSign element={element} />,
  )
}

// Адрес веток по адресу панели — и у элемента, которого на карте уже нет. У линии своих веток нет.
function addressHome(map: string, address: string): CommentHome | null {
  const [, kind, id] = /^(lane|point|trigger|event)-(.+)$/.exec(address) ?? []
  return kind && id ? { ref: `xpm:${kind}:${map}/${id}` } : null
}

const LINK =
  'inline-flex items-center gap-2 h-control rounded-control border-0 bg-transparent text-label text-primary cursor-pointer hover:bg-control-hover active:bg-control-active active:transition-none'

// Шапка элемента: справа сверху место под «Скрыть панель». Первой над ней — «←» к списку, из которого открыли элемент:
// она короткая, и места под кнопку ей не нужно.
function Head({ children }: { children: ReactNode }) {
  return (
    <div className="flex-none flex flex-col gap-2 pt-6 pb-4 pl-4 pr-4 [&>:first-child:not([data-back])]:pr-12">
      <BackToList />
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
      data-tip={label}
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
function Paper({ element, map }: { element: Exclude<MapElement, { kind: 'link' }>; map: XpmMap }) {
  if (element.kind === 'lane') return <Tile lane={element.lane} map={map} large />
  return <Sign node={element.node} large />
}

// Знак элемента на язычке спрятанной панели: знак узла или линии, у дорожки — человечек или машина.
function TabSign({ element }: { element: MapElement }) {
  if (element.kind === 'lane') {
    return <Glyph d={element.lane.form === 'машина' ? ICON.machine : ICON.person} size={16} />
  }
  if (element.kind === 'link') return <LineMark link={element.link} />
  return <NodeMark node={element.node} size={16} />
}

function NodeMark({ node, size }: { node: XpmNode; size: number }) {
  const hollow = node.control === 'вне контроля'
  return (
    <svg width={size} height={size} viewBox="-1 -1 2 2" aria-hidden="true">
      {node.type === 'point' ? (
        <circle
          r={hollow ? 0.8 : 0.9}
          fill={hollow ? 'none' : 'currentColor'}
          stroke="currentColor"
          strokeWidth={hollow ? 0.2 : 0}
        />
      ) : (
        <path d="M0 -0.9L0.9 0L0 0.9L-0.9 0Z" fill="none" stroke="currentColor" strokeWidth="0.2" />
      )}
    </svg>
  )
}

function Sign({ node, large = false }: { node: XpmNode; large?: boolean }) {
  return (
    <span
      className={cn(
        'flex flex-none items-center justify-center bg-(--map-paper) text-(--map-ink)',
        large ? 'size-control rounded-control' : 'size-icon-md rounded-tag',
      )}
    >
      <NodeMark node={node} size={large ? 16 : 12} />
    </span>
  )
}

// Концы линии в шапке: знак начала, образец линии, знак конца; нажатие на знак открывает его.
function Ends({ link, map, onOpen }: { link: XpmLink; map: XpmMap; onOpen: Open }) {
  const end = (id: string) => {
    const node = map.nodes.find((item) => item.id === id)
    if (!node) return null
    return (
      <button
        type="button"
        aria-label={t('karta.karta-processa.node.aria', { kind: node.type, name: node.name })}
        data-tip={node.name}
        onClick={() => onOpen(`${node.type}-${node.id}`)}
        className={cn(LINK, 'p-0')}
      >
        <Sign node={node} large />
      </button>
    )
  }
  return (
    <span className="flex flex-none items-center gap-1">
      {end(link.from)}
      <Line link={link} />
      {end(link.to)}
    </span>
  )
}

function LineMark({ link }: { link: XpmLink }) {
  const flow = link.type === 'ток'
  const dash = flow ? (link.style === 'штриховая' ? '4 3' : undefined) : '0.1 3.5'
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
      <path d="M3 12h17" strokeDasharray={dash} />
      {flow && <path d="M15 7l5 5l-5 5" />}
    </svg>
  )
}

// Линия на бумаге карты: ток — со стрелкой, штриховая — штрихом, взаимодействие — точками.
function Line({ link }: { link: XpmLink }) {
  return (
    <span className="flex flex-none items-center justify-center size-control rounded-control bg-(--map-paper) text-(--map-ink)">
      <LineMark link={link} />
    </span>
  )
}

// Плитка дорожки — её тон на карте и человек или машина.
function Tile({
  lane,
  map,
  large = false,
}: {
  lane: XpmLane | undefined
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

// Подразделы, которые правят в панели, и таблица решений: в правке у них свои места.
const EDITED: ReadonlySet<BlockGroup['key']> = new Set([
  'in',
  'actions',
  'table',
  'barriers',
  'means',
  'out',
])

// Блок под точкой: на карте, которую правят, — полями, иначе — текстом.
function PointBlock({
  element,
  map,
}: {
  element: Extract<MapElement, { node: XpmNode }>
  map: XpmMap
}) {
  const edit = useMapEdit()
  const groups = blockGroups(element.node, map)
  if (!edit?.editable) return <Block groups={groups} />
  const plain = (group: BlockGroup): PlainSection => ({
    key: groupKey(group),
    title: <GroupTitle group={group} />,
    body: <GroupBody group={group} />,
  })
  const table = groups.find((group) => group.key === 'table')
  return (
    <BlockEdit
      edit={edit}
      element={element}
      map={map}
      title={(field) => <GroupTitle group={{ key: field }} />}
      table={table ? plain(table) : null}
      rest={groups.filter((group) => !EDITED.has(group.key)).map(plain)}
    />
  )
}

function Block({ groups }: { groups: BlockGroup[] }) {
  return (
    <div className="flex flex-col">
      {groups.map((group, index) => (
        <section
          key={groupKey(group)}
          className={cn('flex flex-col gap-1', index > 0 && 'mt-2 pt-1.5 border-t border-subtle')}
        >
          <h4 className="flex items-center gap-2 m-0 min-h-control text-label text-section-head">
            <GroupTitle group={group} />
          </h4>
          <div className="pl-7">
            <GroupBody group={group} />
          </div>
        </section>
      ))}
    </div>
  )
}

const groupKey = (group: BlockGroup) => (group.key === 'own' ? `own-${group.title}` : group.key)

// Подпись подраздела со значком.
function GroupTitle({
  group,
}: {
  group: { key: Exclude<BlockGroup['key'], 'own'> | 'channels' } | { key: 'own'; title: string }
}) {
  return (
    <>
      <span className="flex flex-none justify-center w-icon-md text-icon-subtle">
        <Glyph d={group.key === 'own' ? ICON.own : ICON[group.key]} size={14} />
      </span>
      {group.key === 'own' ? group.title : t(GROUP_LABEL[group.key])}
    </>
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
                {t('karta.blok-pod-tochkoj.barrier-basis.label')}: {item.basis}
              </span>
            )}
            {item.remedies.length > 0 && (
              <>
                <span className="text-caption text-secondary">
                  {t('karta.blok-pod-tochkoj.remedies.label')}
                </span>
                <Items items={item.remedies} />
              </>
            )}
          </li>
        ))}
      </ul>
    )
  }
  return <Items items={group.items} steps={group.key === 'actions'} />
}

// «Действия» идут по порядку, как на карте и в карточке: номер — в начале пункта, в строке; чтецу порядок даёт сам
// нумерованный список, цифру он не читает.
function Items({ items, steps = false }: { items: BlockItem[]; steps?: boolean }) {
  const List = steps ? 'ol' : 'ul'
  return (
    <List className="flex flex-col gap-1 m-0 p-0 list-none">
      {keyed(items, (item) => item.text).map(({ key, item }, at) => {
        const mark = MARK[item.status]
        return (
          <li key={key} className="text-body text-primary [overflow-wrap:anywhere]">
            {steps && (
              <span aria-hidden="true" className="text-step tabular-nums">
                {`${at + 1}. `}
              </span>
            )}
            {item.channel && <span className="text-secondary">{item.channel}: </span>}
            <span>{item.text}</span>
            {item.thing && (
              <span className="text-secondary">
                {' '}
                {t('karta.blok-pod-tochkoj.item-thing.caption')}
              </span>
            )}
            {mark && <span className="text-secondary">, {t(mark).toLowerCase()}</span>}
          </li>
        )
      })}
    </List>
  )
}

function Table({ table }: { table: DecisionTable }) {
  const head =
    table.last === null
      ? table.columns
      : [
          ...table.columns,
          t(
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
  const edit = useMapEdit()
  // Пустые поля, открытые плашкой «Не заполнено»: стоят в конце, пока из них не ушли.
  const [opened, setOpened] = useState<readonly EditableProperty[]>([])
  // Куда отдать фокус, когда строка свойства переедет: в её поле или на её плашку в «Не заполнено». Строка переезжает,
  // когда придёт правка, а не сразу: цель ждёт её. Фокус в разделе снимает цель — дальше фокус ведёт человек.
  const [aim, setAim] = useState<{ key: EditableProperty; at: 'row' | 'chip' } | null>(null)
  const aimed = (key: EditableProperty) => aim?.at === 'row' && aim.key === key
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const own = box.current
    invariant(own, 'раздел «Свойства» на месте')
    const off = new AbortController()
    own.addEventListener('focusin', () => setAim(null), { signal: off.signal })
    return () => off.abort()
  }, [])
  const editing = edit?.editable && 'node' in element ? { edit, node: element } : null
  const node = editing?.node ?? null
  const fields = node ? fieldsOf(node.node) : []
  const shown = propertiesOf(element, map)
  const empty = fields.filter((key) => !shown.some((pair) => pair.key === key))
  const close = (key: EditableProperty) => setOpened((now) => now.filter((item) => item !== key))
  const open = empty.filter((key) => opened.includes(key)).map((key) => ({ key, value: '' }))
  const control = (key: PropertyKey, value: string | true): ReactNode => {
    const field = fields.find((item) => item === key)
    if (node === null || field === undefined) {
      return value === true ? t('karta.podrobnosti-elementa.flag-on.caption') : value
    }
    const label = t(PROPERTY_LABEL[field])
    if (isTextProperty(field)) {
      return (
        <PropertyField
          element={node}
          field={field}
          label={label}
          value={value === true ? '' : value}
          focus={value === ''}
          onLeave={() => close(field)}
        />
      )
    }
    if (isSwitchProperty(field)) {
      return (
        <PropertySwitch
          element={node}
          field={field}
          label={label}
          focus={aimed(field)}
          onOff={() => setAim({ key: field, at: 'chip' })}
        />
      )
    }
    return (
      <PropertySelect
        element={node}
        field={field}
        label={label}
        options={choiceOptions(field, map, nodeOrder(map), t('karta.pravka-karty.not-set.label'))}
        value={node.node[field] ?? ''}
        open={value === ''}
        focus={aimed(field)}
        onPick={(next) => {
          // Снятый выбор уходит в «Не заполнено», выбор из открытого плашкой поля встаёт на своё место.
          if (next === '') setAim({ key: field, at: 'chip' })
          else if (value === '') setAim({ key: field, at: 'row' })
          if (next !== '') close(field)
        }}
        onLeave={() => close(field)}
      />
    )
  }
  const pairs = [...shown, ...open].map(({ key, value }) => ({
    label: t(PROPERTY_LABEL[key]),
    value: control(key, value),
  }))
  const table =
    element.kind === 'trigger'
      ? blockGroups(element.node, map).find((group) => group.key === 'table')
      : undefined
  return (
    <div ref={box} className="flex flex-col gap-4">
      <DescriptionList layout="row" items={pairs} />
      {editing && (
        <Unfilled
          items={empty
            .filter((key) => !opened.includes(key))
            .map((key) => ({ key, label: t(PROPERTY_LABEL[key]), toggle: isSwitchProperty(key) }))}
          focus={aim?.at === 'chip' ? aim.key : null}
          onFill={(key) => {
            if (!isSwitchProperty(key)) {
              setOpened([...opened, key])
              return
            }
            setAim({ key, at: 'row' })
            const { kind, node: own } = editing.node
            void editing.edit.record(switchDraft(editing.edit.map, kind, own.id, key, true))
          }}
        />
      )}
      {table?.key === 'table' && (
        <section className="flex flex-col gap-1">
          <h4 className="m-0 text-label text-section-head">
            {t('karta.blok-pod-tochkoj.table.label')}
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
    return <p className="m-0 text-body text-secondary">{t('karta.element.no-links.empty')}</p>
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

// Точки дорожки слева направо, как на холсте.
function lanePoints(lane: string, map: XpmMap): XpmNode[] {
  const byId = new Map(map.nodes.map((node) => [node.id, node]))
  return nodeOrder(map).flatMap((id) => {
    const node = byId.get(id)
    return node?.type === 'point' && node.lane === lane ? [node] : []
  })
}

// «Линии» узла группами «Откуда», «Куда» и «Взаимодействия»; пустых групп нет. Линий нет — без совета «Соединить»:
// меню «Ещё», куда он ведёт, в панели пока нет.
function Lines({ lines, map, onOpen }: { lines: NodeLines; map: XpmMap; onOpen: Open }) {
  const groups = LINE_GROUPS.filter(([key]) => lines[key].length > 0)
  if (groups.length === 0) {
    return (
      <p className="m-0 text-body text-secondary">
        {t('karta.podrobnosti-elementa.no-lines-read.empty')}
      </p>
    )
  }
  return (
    <div className="flex flex-col">
      {groups.map(([key, label], index) => (
        <section
          key={key}
          className={cn('flex flex-col gap-1', index > 0 && 'mt-2 pt-1.5 border-t border-subtle')}
        >
          <h4 className="m-0 text-label text-section-head">{t(label)}</h4>
          <LineRows rows={lines[key]} map={map} onOpen={onOpen} />
        </section>
      ))}
    </div>
  )
}

// Строка линии: образец открывает свойства линии, знак на другом конце — его панель; ниже — подпись, канал и задержка.
// Кнопка строки под указателем или в фокусе подсвечивает её линию на холсте.
function LineRows({ rows, map, onOpen }: { rows: LineRow[]; map: XpmMap; onOpen: Open }) {
  const nodeAt = (id: string) => map.nodes.find((node) => node.id === id)
  return (
    <ul className="flex flex-col gap-2 m-0 p-0 list-none">
      {keyed(rows, ({ link }) => `${link.from}>${link.to}`).map(({ key, item }) => {
        const { link, other, label, channel, delay } = item
        const end = nodeAt(other)
        const line = `${link.from}>${link.to}`
        const light = {
          onPointerEnter: () => lightLine(line),
          onPointerLeave: () => lightLine(null),
          onFocus: () => lightLine(line),
          onBlur: () => lightLine(null),
        }
        const open = t('karta.podrobnosti-elementa.line-open.aria', {
          from: nodeAt(link.from)?.name ?? link.from,
          to: nodeAt(link.to)?.name ?? link.to,
        })
        return (
          <li key={key} className="flex items-start gap-2 min-w-0">
            <button
              type="button"
              aria-label={open}
              data-tip={open}
              onClick={() => onOpen(`link-${line}`)}
              {...light}
              className={cn(LINK, 'flex-none p-0')}
            >
              <Line link={link} />
            </button>
            <div className="flex flex-col flex-1 min-w-0">
              {end ? (
                <button
                  type="button"
                  aria-label={t('karta.karta-processa.node.aria', {
                    kind: end.type,
                    name: end.name,
                  })}
                  onClick={() => onOpen(`${end.type}-${end.id}`)}
                  {...light}
                  className={cn(LINK, 'min-w-0 -ml-1 px-1')}
                >
                  <Sign node={end} />
                  <span className="truncate">{end.name}</span>
                </button>
              ) : (
                <span className="flex items-center h-control text-label text-secondary">
                  {other}
                </span>
              )}
              {(label || channel || delay) && (
                <span className="flex flex-wrap gap-x-2 text-caption text-secondary [overflow-wrap:anywhere]">
                  {label && <span>{label}</span>}
                  {channel && (
                    <span>{t('karta.podrobnosti-elementa.row-channel.caption', { channel })}</span>
                  )}
                  {delay && (
                    <span
                      data-tip={t('karta.pravka-karty.link-delay-time.label')}
                      className="inline-flex items-center gap-1"
                    >
                      <Glyph d={ICON.delay} size={12} />
                      {delay}
                    </span>
                  )}
                </span>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

// «Точки» дорожки слева направо с числом барьеров, ниже — её «Взаимодействия».
function Points({
  points,
  contacts,
  map,
  onOpen,
}: {
  points: XpmNode[]
  contacts: LineRow[]
  map: XpmMap
  onOpen: Open
}) {
  return (
    <div className="flex flex-col">
      {points.length > 0 && (
        <ul className="flex flex-col gap-1 m-0 p-0 list-none">
          {points.map((node) => {
            const barriers = node.barriers?.length ?? 0
            const count = t('karta.podrobnosti-elementa.lane-point-barriers.aria', {
              count: barriers,
            })
            return (
              <li key={node.id} className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  aria-label={t('karta.karta-processa.node.aria', {
                    kind: node.type,
                    name: node.name,
                  })}
                  onClick={() => onOpen(`point-${node.id}`)}
                  className={cn(LINK, 'flex-1 min-w-0 -ml-1 px-1')}
                >
                  <Sign node={node} />
                  <span className="flex-1 min-w-0 truncate text-left">{node.name}</span>
                </button>
                {barriers > 0 && (
                  <span
                    data-tip={count}
                    className="flex-none inline-flex items-center gap-1 text-caption text-secondary"
                  >
                    <Glyph d={ICON.barriers} size={12} />
                    <span className="sr-only">{count}</span>
                    <span aria-hidden="true" className="tabular-nums">
                      {barriers}
                    </span>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {contacts.length > 0 && (
        <section
          className={cn(
            'flex flex-col gap-1',
            points.length > 0 && 'mt-2 pt-1.5 border-t border-subtle',
          )}
        >
          <h4 className="m-0 text-label text-section-head">
            {t('karta.podrobnosti-elementa.lines-contact.label')}
          </h4>
          <LineRows rows={contacts} map={map} onOpen={onOpen} />
        </section>
      )}
    </div>
  )
}
