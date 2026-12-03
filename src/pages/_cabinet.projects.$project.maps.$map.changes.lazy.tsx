import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { createLazyFileRoute, getRouteApi } from '@tanstack/react-router'
import {
  type KeyboardEvent,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { z } from 'zod'
import {
  type ChangeFailure,
  type ChangeItem,
  COLLISION,
  type Decision,
  type JournalChange,
  mapChangesQueryOptions,
  PENDING_STATES,
  type PendingFilter,
  writtenTime,
} from '@/entities/change'
import { projectQueryOptions } from '@/entities/project'
import { sessionQueryOptions } from '@/entities/session'
import { elementAt, useMapChange, type XpmMap, xpmMapQueryOptions } from '@/entities/xpm-map'
import { type TextKey, t } from '@/shared/i18n'
import { changeDay, cn } from '@/shared/lib'
import { Alert } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Banner } from '@/shared/ui/banner'
import { Button } from '@/shared/ui/button'
import { DescriptionList } from '@/shared/ui/description-list'
import { EmptyState } from '@/shared/ui/empty-state'
import { Icon } from '@/shared/ui/icon'
import { IconButton } from '@/shared/ui/icon-button'
import { TextLink } from '@/shared/ui/link'
import { listSteps } from '@/shared/ui/listbox'
import { showToast } from '@/shared/ui/toast'

const route = getRouteApi('/_cabinet/projects/$project/maps/$map/changes')

export const Route = createLazyFileRoute('/_cabinet/projects/$project/maps/$map/changes')({
  component: ChangesPage,
})

const FILTERS: readonly { id: PendingFilter; title: TextKey }[] = [
  { id: 'all', title: 'pravki.pravki-agenta.all.tab' },
  { id: 'assumed', title: 'pravki.pravki-agenta.assumed.tab' },
  { id: 'collisions', title: 'pravki.pravki-agenta.collisions.tab' },
]

// Поле правки словами — подписями блока под точкой; поле без подписи в разборе не называется.
const FIELDS: Readonly<Record<string, TextKey>> = {
  channels: 'karta.blok-pod-tochkoj.channels.label',
  in: 'karta.blok-pod-tochkoj.in.label',
  actions: 'karta.blok-pod-tochkoj.actions.label',
  barriers: 'karta.blok-pod-tochkoj.barriers.label',
  means: 'karta.blok-pod-tochkoj.means.label',
  out: 'karta.blok-pod-tochkoj.out.label',
  table: 'karta.blok-pod-tochkoj.table.label',
  thoughts: 'karta.blok-pod-tochkoj.thoughts.label',
  feelings: 'karta.blok-pod-tochkoj.feelings.label',
  insights: 'karta.blok-pod-tochkoj.insights.label',
  ideas: 'karta.blok-pod-tochkoj.ideas.label',
  mark: 'pravki.pravki-agenta.field-mark.caption',
}

// Список живой: новые правки приходят, пока он открыт.
const LIVE = 30_000

// Значение правки — словами: строка, пункт с текстом или именем, список из них; остальное разбор не пишет.
const WordSchema = z.looseObject({ text: z.string().optional(), name: z.string().optional() })

function wordsOf(value: unknown): string[] {
  if (typeof value === 'string') return value === '' ? [] : [value]
  if (typeof value === 'number' || typeof value === 'boolean') return [String(value)]
  if (Array.isArray(value)) return value.flatMap(wordsOf)
  const word = WordSchema.safeParse(value)
  if (!word.success) return []
  return wordsOf(word.data.text ?? word.data.name)
}

// Адрес элемента правки xpm:<вид>:<карта>/<id> — адрес элемента на холсте «вид-id».
function addressOf(ref: string): string | undefined {
  const [, kind, id] = /^xpm:([a-z]+):[^/]+\/(.+)$/.exec(ref) ?? []
  return kind === undefined || id === undefined ? undefined : `${kind}-${id}`
}

// Где правка — словами: элемент по его виду и имени; элемента на карте уже нет — имя из того, каким он был.
function whereOf(content: XpmMap, { ref, before }: ChangeItem): string {
  const address = addressOf(ref)
  const element = address === undefined ? null : elementAt(content, address)
  const node = element !== null && 'node' in element ? element.node : undefined
  const name = node?.name ?? WordSchema.safeParse(before).data?.name ?? ref
  return t('pravki.pravki-agenta.element.caption', {
    kind: node?.type === 'point' ? 'point' : 'other',
    name,
  })
}

// Когда — днём и временем записи, как в файле правок; сегодняшний день — словом.
function whenOf(at: string): string {
  const [, date = '', time = ''] = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(at) ?? []
  if (date === '') return at
  const today = new Date()
  const local = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-')
  return t('pravki.pravki-agenta.when.caption', {
    day: date === local ? 'today' : 'other',
    date: changeDay(at),
    time,
  })
}

const whoOf = (by: string) => (by === 'агент' ? t('pravki.pravki-agenta.who-agent.caption') : by)

// Отказ отмены ответа — уведомление с причиной, оно гаснет само; ответ остаётся.
const UNDO_REFUSALS: Partial<Record<ChangeFailure, TextKey>> = {
  'undo-unavailable': 'pravki.spisok-pravok.undo-unavailable.toast',
  changed: 'pravki.spisok-pravok.undo-element-changed.toast',
}

// Клавиши, которые поле ввода оставляет себе.
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)

function subscribeOnline(notify: () => void) {
  window.addEventListener('online', notify)
  window.addEventListener('offline', notify)
  return () => {
    window.removeEventListener('online', notify)
    window.removeEventListener('offline', notify)
  }
}

function StateBadge({ state }: { state: JournalChange['state'] }) {
  if (state === null) return null
  return (
    <span
      className="flex-none"
      data-tip={t(
        state === COLLISION
          ? 'pravki.pravki-agenta.collision.tooltip'
          : 'pravki.pravki-agenta.assumed.tooltip',
      )}
    >
      <Badge muted={state !== COLLISION}>{state}</Badge>
    </span>
  )
}

interface Failed {
  n: number
  decision: Decision
  reason: ChangeFailure
}

function ChangesPage() {
  const { project, map } = route.useParams()
  const { filter = 'all', panel } = route.useSearch()
  const navigate = route.useNavigate()
  const title = useId()
  const detailsTitle = useId()
  const clashTitle = useId()
  const options = useId()
  const { data: mapData } = useSuspenseQuery(xpmMapQueryOptions(project, map))
  const list = useSuspenseQuery({
    ...mapChangesQueryOptions(project, map, PENDING_STATES[filter]),
    refetchInterval: LIVE,
  })
  const { data: projectData } = useSuspenseQuery(projectQueryOptions(project))
  const { data: session } = useQuery(sessionQueryOptions)
  const change = useMapChange(project, map)
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  )
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<Failed | null>(null)
  const rows = useRef(new Map<number, HTMLDivElement>())
  const cleared = useRef<HTMLHeadingElement>(null)
  const moved = useRef(false)
  // Правка, на которую ответили последней на этом листе: отмена ответа возвращает её в список и выбирает.
  const answered = useRef<number | null>(null)
  // Отмену зовут и позже — из уведомления: она берёт запись правок на момент нажатия, а не показа.
  const latest = useRef(change)
  const alive = useRef(false)
  useEffect(() => {
    latest.current = change
  })
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const { counts, changes } = list.data
  const selected = changes.find(({ n }) => n === panel)
  const archived = projectData?.archived === true
  const answering = online && !archived

  // После ответа и его отмены фокус — на выбранной строке, как только она в списке: разбор идёт подряд, а разбор новой
  // строки объявляется вежливо. Ответили на последнюю — фокус на заголовке листа.
  useEffect(() => {
    const listed = changes.some(({ n }) => n === panel)
    const row = listed && panel !== undefined ? rows.current.get(panel) : undefined
    const target = row ?? cleared.current
    if (!moved.current || target === null) return
    moved.current = false
    target.focus()
  }, [panel, changes])

  const choose = (n: number | undefined) => {
    void navigate({ search: (search) => ({ ...search, panel: n }), replace: true })
  }

  const pickFilter = (next: PendingFilter) => {
    void navigate({ search: next === 'all' ? {} : { filter: next } })
  }

  // Отмена ответа на правку n — из уведомления, кнопкой над списком и Ctrl+Z: правка снова ждёт ответа, её выбирают в
  // списке. Ответили после неё на другую — отменяют уже тот ответ.
  const undoAnswer = async (n: number | null) => {
    if (n === null || answered.current !== n || latest.current.last === null) return
    const failure = await latest.current.undo()
    if (failure !== null) {
      const refusal = UNDO_REFUSALS[failure]
      if (refusal !== undefined) showToast(t(refusal))
      return
    }
    answered.current = null
    if (!alive.current) return
    moved.current = true
    choose(n)
  }

  // Ctrl+Z (на Mac — Cmd+Z) — по коду клавиши, в любой раскладке; в поле ввода клавиша у поля.
  const onUndoKey = useEffectEvent((event: globalThis.KeyboardEvent) => {
    const chord = (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey
    if (!chord || event.code !== 'KeyZ' || typing(event.target) || answered.current === null) return
    event.preventDefault()
    void undoAnswer(answered.current)
  })
  useEffect(() => {
    const listen = (event: globalThis.KeyboardEvent) => onUndoKey(event)
    document.addEventListener('keydown', listen)
    return () => document.removeEventListener('keydown', listen)
  }, [])

  const answer = async (target: JournalChange, decision: Decision, edit = false) => {
    setBusy(true)
    setFailed(null)
    const reason = await change.decide(target.n, decision)
    setBusy(false)
    if (reason !== null) {
      setFailed({ n: target.n, decision, reason })
      return
    }
    answered.current = target.n
    if (decision === 'reject') {
      const clash = target.state === COLLISION
      showToast(
        t(
          clash
            ? 'pravki.spisok-pravok.collision-kept.toast'
            : 'pravki.spisok-pravok.rejected.toast',
        ),
        {
          label: t(
            clash
              ? 'pravki.spisok-pravok.collision-kept-undo.action'
              : 'pravki.spisok-pravok.rejected-undo.action',
          ),
          run: () => void undoAnswer(target.n),
        },
      )
    }
    const first = target.items[0]
    const address = first === undefined ? undefined : addressOf(first.ref)
    if (edit && address !== undefined) {
      void navigate({
        to: '/projects/$project/maps/$map/elements/$element',
        params: { project, map, element: address },
      })
      return
    }
    const next = changes[changes.indexOf(target) + 1]
    moved.current = true
    choose(next?.n)
  }

  // Esc снимает выбор правки; стрелки, Home и End ходят по строкам и сразу открывают разбор, фокус — в списке.
  const onListKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && selected !== undefined) {
      choose(undefined)
      return
    }
    const step = listSteps[event.key]
    if (step === undefined || changes.length === 0) return
    event.preventDefault()
    const at = selected === undefined ? -1 : changes.indexOf(selected)
    const next = changes[step(at, changes.length)]
    if (next === undefined) return
    moved.current = true
    choose(next.n)
  }

  const decided = counts.confirmed + counts.rejected
  if (counts.pending === 0) {
    return (
      <div className="flex flex-col gap-4">
        <h1 ref={cleared} tabIndex={-1} className="m-0 text-title-lg outline-none">
          {t('pravki.spisok-pravok.loading.title')}
        </h1>
        {decided === 0 ? (
          <EmptyState>{t('pravki.spisok-pravok.empty-first-run.empty')}</EmptyState>
        ) : (
          <EmptyState
            action={
              <TextLink to="/projects/$project/maps/$map/version" params={{ project, map }}>
                {t('pravki.spisok-pravok.cleared-version.link')}
              </TextLink>
            }
          >
            {t('pravki.spisok-pravok.empty-cleared.empty')}
          </EmptyState>
        )}
      </div>
    )
  }

  const clash = selected?.state === COLLISION
  // Места столкновения — из неразобранных правок карты: там у элемента и действующее значение, и его правка. Карта
  // их ещё не получила — что видел автор и что он хотел, из списка.
  const placed = mapData.pending.find(({ n }) => n === selected?.n)?.items ?? selected?.items ?? []

  return (
    <div className="flex flex-col gap-4 desktop:h-full desktop:min-h-0">
      {archived && (
        <Alert tone="info" title={t('app.shell.alert-info.label')}>
          <p>{t('pravki.spisok-pravok.read-only.inline-message')}</p>
        </Alert>
      )}
      {!online && (
        <Alert tone="info" title={t('app.shell.alert-info.label')} role="status">
          <p>{t('pravki.spisok-pravok.offline.inline-message')}</p>
        </Alert>
      )}
      {list.isRefetchError && (
        <Banner
          icon={
            <>
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 3" />
            </>
          }
          action={{
            label: t('pravki.spisok-pravok.stale-retry.action'),
            run: () => void list.refetch(),
          }}
        >
          {t('pravki.spisok-pravok.stale.banner', {
            time: writtenTime(new Date(list.dataUpdatedAt)),
          })}
        </Banner>
      )}
      {failed && (
        <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
          <p>{t('pravki.spisok-pravok.error-action.inline-message')}</p>
          <div className="mt-3">
            <Button
              onClick={() => {
                const target = changes.find(({ n }) => n === failed.n)
                if (target) void answer(target, failed.decision)
              }}
            >
              {t('pravki.spisok-pravok.answer-retry.action')}
            </Button>
          </div>
        </Alert>
      )}
      <div className="flex flex-1 gap-6 min-h-0">
        <section aria-labelledby={title} className="flex flex-col gap-3 w-detail flex-none min-h-0">
          <div className="flex items-center justify-between gap-4">
            <h1 id={title} className="m-0 text-title-lg">
              {t('pravki.pravki-agenta.title.title', { count: counts.pending })}
            </h1>
            {answering && (
              <IconButton
                label={t('pravki.pravki-agenta.undo.tooltip')}
                disabled={change.last === null}
                {...(change.last === null && {
                  'data-tip': t('pravki.pravki-agenta.undo-empty.tooltip'),
                })}
                onClick={() => void undoAnswer(answered.current)}
              >
                <Icon size="sm">
                  <path d="M9 14l-4 -4l4 -4" />
                  <path d="M5 10h11a4 4 0 1 1 0 8h-1" />
                </Icon>
              </IconButton>
            )}
          </div>
          <fieldset aria-labelledby={title} className="flex gap-1 m-0 p-0 border-0">
            {FILTERS.map((item) => (
              <Button
                key={item.id}
                variant={item.id === filter ? 'secondary' : 'tertiary'}
                aria-pressed={item.id === filter}
                onClick={() => pickFilter(item.id)}
              >
                {t(item.title)}
              </Button>
            ))}
          </fieldset>
          {changes.length === 0 ? (
            <EmptyState
              action={
                <Button variant="tertiary" onClick={() => pickFilter('all')}>
                  {t('pravki.spisok-pravok.show-all.action')}
                </Button>
              }
            >
              {t('pravki.spisok-pravok.empty-filtered.empty')}
            </EmptyState>
          ) : (
            <div
              role="listbox"
              aria-labelledby={title}
              onKeyDown={onListKey}
              className="flex flex-col gap-1 m-0 p-0 list-none min-h-0 overflow-y-auto overscroll-contain"
            >
              {changes.map((item, index) => {
                const first = item.items[0]
                const field = first?.field === undefined ? undefined : FIELDS[first.field]
                const current = item.n === selected?.n
                return (
                  <div
                    key={item.n}
                    id={`${options}-${item.n}`}
                    ref={(row) => {
                      if (row) rows.current.set(item.n, row)
                      else rows.current.delete(item.n)
                    }}
                    role="option"
                    aria-selected={current}
                    tabIndex={current || (selected === undefined && index === 0) ? 0 : -1}
                    onClick={() => choose(item.n)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        choose(item.n)
                      }
                    }}
                    className="flex flex-col gap-0.5 py-2 px-3 rounded-control cursor-pointer hover:bg-row-hover aria-selected:bg-selected"
                  >
                    <span className="text-body-strong truncate">
                      {first ? whereOf(mapData.content, first) : item.action}
                    </span>
                    {first && field !== undefined && (
                      <span className="text-body text-secondary truncate">
                        {`${t(field)}: ${wordsOf(first.after).join(', ')}`}
                      </span>
                    )}
                    <span className="flex items-center gap-2 text-caption text-secondary">
                      <StateBadge state={item.state} />
                      {`${whoOf(item.by)} · ${whenOf(item.at)}`}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </section>
        <section
          aria-labelledby={selected ? detailsTitle : undefined}
          className="flex flex-col gap-4 flex-1 min-w-0 min-h-0 overflow-y-auto overscroll-contain"
        >
          {selected === undefined ? (
            <EmptyState>{t('pravki.pravki-agenta.none-selected.empty')}</EmptyState>
          ) : (
            <>
              <div role="status" className="flex items-center gap-2">
                <h2 id={detailsTitle} className="m-0 text-title">
                  {t('pravki.pravki-agenta.details.section-title', { n: selected.n })}
                </h2>
                <StateBadge state={selected.state} />
              </div>
              <DescriptionList
                items={[
                  { label: t('pravki.pravki-agenta.who.label'), value: whoOf(selected.by) },
                  { label: t('pravki.pravki-agenta.when.label'), value: whenOf(selected.at) },
                ]}
              />
              <ItemsTable
                project={project}
                map={map}
                content={mapData.content}
                items={selected.items}
              />
              {!clash && answering && (
                <>
                  <p className="m-0 text-caption text-secondary">
                    {t('pravki.pravki-agenta.signed-as.caption')} {session?.name}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="primary"
                      disabled={busy}
                      onClick={() => void answer(selected, 'confirm')}
                    >
                      {t('pravki.pravki-agenta.confirm.action')}
                    </Button>
                    <span data-tip={t('pravki.pravki-agenta.confirm-edit.tooltip')}>
                      <Button
                        disabled={busy}
                        onClick={() => void answer(selected, 'confirm', true)}
                      >
                        {t('pravki.pravki-agenta.confirm-edit.action')}
                      </Button>
                    </span>
                    <span data-tip={t('pravki.pravki-agenta.reject.tooltip')}>
                      <Button disabled={busy} onClick={() => void answer(selected, 'reject')}>
                        {t('pravki.pravki-agenta.reject.action')}
                      </Button>
                    </span>
                  </div>
                </>
              )}
            </>
          )}
        </section>
        {selected !== undefined && clash && (
          <aside
            aria-labelledby={clashTitle}
            className="flex flex-col gap-4 w-detail flex-none min-h-0 overflow-y-auto overscroll-contain"
          >
            <h2 id={clashTitle} className="m-0 text-title">
              {t('karta.stolknovenie-pravok.title.section-title')}
            </h2>
            <p className="m-0 text-body text-secondary">
              {t('karta.stolknovenie-pravok.choose.hint')}
            </p>
            {placed.map((item) => (
              <DescriptionList
                key={`${item.ref}:${item.field ?? ''}`}
                items={[
                  {
                    label: t('karta.stolknovenie-pravok.before.label'),
                    value: wordsOf(item.before).join(', ') || '—',
                  },
                  {
                    label: t('karta.stolknovenie-pravok.current.label'),
                    value: `${wordsOf(item.current).join(', ') || '—'}${item.change ? ` · ${whoOf(item.change.by)}, ${whenOf(item.change.at)}` : ''}`,
                  },
                  {
                    label: t('karta.stolknovenie-pravok.incoming.label'),
                    value: `${wordsOf(item.after).join(', ') || '—'} · ${whoOf(selected.by)}, ${whenOf(selected.at)}`,
                  },
                ]}
              />
            ))}
            {answering && (
              <div className="flex flex-wrap items-center gap-2">
                <Button disabled={busy} onClick={() => void answer(selected, 'reject')}>
                  {t('karta.stolknovenie-pravok.keep-current.action')}
                </Button>
                <Button
                  variant="primary"
                  disabled={busy}
                  onClick={() => void answer(selected, 'confirm')}
                >
                  {t('karta.stolknovenie-pravok.take-incoming.action')}
                </Button>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  )
}

interface ItemsTableProps {
  project: string
  map: string
  content: XpmMap
  items: readonly ChangeItem[]
}

// «Где — было — стало»: у каждого элемента правки только то, что поменялось. Добавленное и удалённое отмечены не только
// цветом: зачёркнуто или подчёркнуто и названо для чтеца.
function ItemsTable({ project, map, content, items }: ItemsTableProps) {
  return (
    <table className="w-full border-collapse text-body">
      <thead>
        <tr className="text-left text-caption text-secondary">
          <th scope="col" className="py-1 pr-3 font-normal">
            {t('pravki.pravki-agenta.where.column-header')}
          </th>
          <th scope="col" className="py-1 pr-3 font-normal">
            {t('pravki.pravki-agenta.before.column-header')}
          </th>
          <th scope="col" className="py-1 font-normal">
            {t('pravki.pravki-agenta.after.column-header')}
          </th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => {
          const before = wordsOf(item.before)
          const after = wordsOf(item.after)
          const removed = before.filter((word) => !after.includes(word))
          const added = after.filter((word) => !before.includes(word))
          const field = item.field === undefined ? undefined : FIELDS[item.field]
          const address = addressOf(item.ref)
          return (
            <tr
              key={`${item.ref}:${item.field ?? ''}`}
              className="align-top border-t border-subtle"
            >
              <th scope="row" className="py-2 pr-3 text-left font-normal">
                <span className="flex flex-col gap-0.5">
                  <span className="text-body-strong">{whereOf(content, item)}</span>
                  {field !== undefined && <span className="text-secondary">{t(field)}</span>}
                  {address !== undefined && elementAt(content, address) !== null && (
                    <TextLink
                      to="/projects/$project/maps/$map/elements/$element"
                      params={{ project, map, element: address }}
                    >
                      {t('pravki.pravki-agenta.show-on-map.link')}
                    </TextLink>
                  )}
                </span>
              </th>
              <td className="py-2 pr-3">
                <Words words={before} marked={removed} mark="removed" />
              </td>
              <td className="py-2">
                <Words words={after} marked={added} mark="added" />
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function Words({
  words,
  marked,
  mark,
}: {
  words: readonly string[]
  marked: readonly string[]
  mark: 'added' | 'removed'
}) {
  if (words.length === 0) return <span className="text-secondary">—</span>
  return (
    <ul className="flex flex-col gap-1 m-0 p-0 list-none">
      {words.map((word) => (
        <li key={word}>{marked.includes(word) ? <MarkedWord word={word} mark={mark} /> : word}</li>
      ))}
    </ul>
  )
}

function MarkedWord({ word, mark }: { word: string; mark: 'added' | 'removed' }) {
  const Tag = mark === 'added' ? 'ins' : 'del'
  return (
    <Tag
      className={cn('decoration-1', mark === 'added' ? 'underline' : 'line-through')}
      data-tip={t(
        mark === 'added'
          ? 'pravki.pravki-agenta.added-mark.tooltip'
          : 'pravki.pravki-agenta.removed-mark.tooltip',
      )}
    >
      <span className="sr-only">
        {t(
          mark === 'added'
            ? 'pravki.pravki-agenta.added-text.aria'
            : 'pravki.pravki-agenta.removed-text.aria',
        )}{' '}
      </span>
      {word}
    </Tag>
  )
}
