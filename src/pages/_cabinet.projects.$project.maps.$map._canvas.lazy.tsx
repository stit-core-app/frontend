import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createLazyFileRoute,
  getRouteApi,
  Link,
  Outlet,
  useNavigate,
  useParams,
  useRouter,
} from '@tanstack/react-router'
import { type ReactNode, useEffect, useEffectEvent, useState } from 'react'
import { type ChangeFailed, type ChangeFailure, writtenTime } from '@/entities/change'
import {
  addressOf,
  elementAt,
  elementRef,
  type MapElement,
  type MapLive,
  useMapChange,
  useMapLive,
  useMapRefreshing,
  useMapShownAt,
  type XpmMap,
  type XpmMapResponse,
  xpmMapQueryOptions,
} from '@/entities/xpm-map'
import {
  connectDraft,
  MapEditProvider,
  moveDraft,
  SignTools,
  spanDrafts,
} from '@/features/element-edit'
import {
  MapCommentsView,
  restoreRemoved,
  signTalks,
  useCommentsUi,
  useMapComments,
} from '@/features/map-comments'
import {
  MapReviewView,
  reviewCounts,
  reviewTotal,
  useAnswer,
  useMapFindings,
} from '@/features/map-review'
import { SignatureDialog } from '@/features/signature'
import { addedNodeId, type NewNode, newNodeDraft, type ZoneSpan } from '@/features/xpm-add-element'
import { RelationRetry } from '@/features/xpm-add-map'
import { ApiError } from '@/shared/api'
import { t } from '@/shared/i18n'
import { cn, whenIdle } from '@/shared/lib'
import { Alert } from '@/shared/ui/alert'
import { Banner } from '@/shared/ui/banner'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { IconButton } from '@/shared/ui/icon-button'
import { TextLink } from '@/shared/ui/link'
import { Spinner } from '@/shared/ui/spinner'
import { showToast } from '@/shared/ui/toast'
import {
  CHANNEL_ICONS,
  channelChip,
  isSearchKey,
  MapCanvas,
  type MapPick,
  type MapSelection,
  type SignNotice,
} from '@/widgets/xpm-canvas'
import {
  type LegendChannel,
  MapSheetFoot,
  MapSideViews,
  SEARCH_FIELD_ID,
  type SideView,
  SideViewReturnContext,
  sideViewTools,
} from '@/widgets/xpm-side-views'

const mapRoute = getRouteApi('/_cabinet/projects/$project/maps/$map')
const projectRoute = getRouteApi('/_cabinet/projects/$project')

export const Route = createLazyFileRoute('/_cabinet/projects/$project/maps/$map/_canvas')({
  component: CanvasLayout,
})

function CanvasLayout() {
  const { name } = mapRoute.useLoaderData()
  const { project, map } = mapRoute.useParams()
  const { data, error, refetch } = useQuery(xpmMapQueryOptions(project, map))

  // Карта на экране остаётся, даже если обновить её не вышло.
  if (data) return <OpenedMap key={`${project}/${map}`} data={data} />
  const toMaps = (label: string) => (
    <TextLink to="/projects/$project" params={{ project }}>
      {label}
    </TextLink>
  )
  if (error instanceof ApiError && error.status === 404) {
    return (
      <Sheet center>
        <h1 className="m-0 text-section">{t('karta.holst.not-found.title')}</h1>
        <p className="m-0 text-body text-secondary">{t('karta.holst.not-found.body')}</p>
        {toMaps(t('karta.holst.not-found-to-maps.link'))}
      </Sheet>
    )
  }
  // Сеанс закончился — «Повторить» не поможет: экран ошибки кабинета ведёт на вход и обратно.
  if (error instanceof ApiError && error.status === 401) throw error
  return (
    <Sheet>
      {/* Заголовок заготовки: придёт карта — его сменит заголовок открытой карты. */}
      <h1 data-placeholder="" className="sr-only">
        {t('karta.karta-processa.title.title', { map: name })}
      </h1>
      {error ? (
        <div className="max-w-text-max">
          <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
            <p>{t('karta.holst.error-load.inline-message', { reason: reasonOf(error) })}</p>
            <p className="flex flex-wrap items-center gap-3">
              <Button onClick={() => void refetch()}>{t('karta.holst.retry.action')}</Button>
              {toMaps(t('karta.holst.error-to-maps.link'))}
            </p>
          </Alert>
        </div>
      ) : (
        <Spinner label={t('karta.holst.loading-initial.status')} />
      )}
    </Sheet>
  )
}

// Клавиши, которые поле ввода оставляет себе.
const FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (FIELDS.has(target.tagName) || target.isContentEditable)

// Пока карты нет, у листа свои поля и прокрутка: каркас полотна их не даёт.
function Sheet({ center = false, children }: { center?: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        'h-full p-page overflow-auto',
        center && 'flex flex-col items-center justify-center gap-4 text-center',
      )}
    >
      {children}
    </div>
  )
}

// Причина словами — первая фраза ответа сервера: она встаёт в середину сообщения. Без неё — общая причина реестра.
function reasonOf(error: Error): string {
  if (error instanceof ApiError && error.detail) return reasonText(error.detail)
  return t('app.shell.reason-server-error.label')
}

// Образцы плашек для легенды — первые каналы карты: слово и значок даёт правило полотна.
function samplesOf(content: XpmMap): LegendChannel[] {
  return (content.channels ?? []).slice(0, 2).map((channel) => {
    const { word, icon } = channelChip(channel)
    return { word, icon: CHANNEL_ICONS[icon] }
  })
}

// Почему кабинет не отменил правку — ветка уведомления: карту изменили, перезагрузили из файлов или другое.
const undoCause = (failure: ChangeFailure) =>
  failure === 'stale' || failure === 'reloaded' ? failure : 'other'

// Что выбрано, говорит адрес: нажатие на карте меняет его, и по нему же экран элемента открывает панель справа.
function OpenedMap({ data }: { data: XpmMapResponse }) {
  const { content } = data
  const { name } = mapRoute.useLoaderData()
  const { project, map } = mapRoute.useParams()
  const { element } = useParams({ strict: false })
  const navigate = useNavigate()
  const router = useRouter()
  // Карта на экране — в простое догружаем часть панели элемента: первый выбор знака её не ждёт.
  useEffect(
    () =>
      whenIdle(() => {
        void router.loadRouteChunk(
          router.routesById['/_cabinet/projects/$project/maps/$map/_canvas/elements/$element'],
        )
      }),
    [router],
  )
  const [view, setView] = useState<SideView | null>(null)
  const [query, setQuery] = useState('')
  // Откуда открыли поиск клавишей «/»: туда вернётся фокус, когда вид закроют.
  const [back, setBack] = useState<HTMLElement | null>(null)
  // Список вида, из которого открыли элемент: над его панелью «←» ведёт назад к этому списку.
  const [from, setFrom] = useState<SideView | null>(null)
  const change = useMapChange(project, map)
  const live = useMapLive(project, map, change.unwritten)
  const { archived } = projectRoute.useLoaderData()
  const client = useQueryClient()
  const comments = useMapComments(project, map, data.comments?.changed_at)
  const talks = comments.data?.counts.open ?? data.comments?.open ?? 0
  const signs = signTalks(comments.data?.threads ?? [])
  const findings = useMapFindings(project, map, data.version)
  const answer = useAnswer(project, map)
  const counts = reviewCounts(data, findings.data?.open ?? 0)
  const review = reviewTotal(counts)
  // Карту только читают — в архиве и в папке только для чтения: комментариев нет, на находки не отвечают.
  const readOnly = archived || data.folder.access === 'read-only'
  // Правку не записали без подписи — окно подписи; подпись задана — правка уходит снова. Окно закрыли — правка ждёт
  // у знака, и её повтор без подписи откроет окно снова.
  const [unsigned, setUnsigned] = useState<ChangeFailed | null>(null)
  const signing = change.failed?.reason === 'signature' && change.failed !== unsigned
  // Править можно черновик в папке на запись: устойчивую и встроенную карты, карту проекта в архиве и карту без файлов
  // на устройстве только смотрят, группы правки на островке у них нет. Пока правка не записана, новой не начинают —
  // сначала её повторяют или отменяют. Без связи карту только смотрят.
  const writable =
    data.folder.access === 'editable' &&
    data.status === 'draft' &&
    !archived &&
    data.folder.files_write !== 'unavailable'
  const editable = writable && !change.unwritten && !live.offline
  const add = async (node: NewNode) => addedNodeId(await change.record(newNodeDraft(map, node)))
  // Новый участок серой зоны — правками её полей по одной: следующую пишут, когда записана предыдущая.
  const respan = async (id: string, span: ZoneSpan) => {
    const zone = content.zones?.find((item) => item.id === id)
    for (const draft of zone ? spanDrafts(map, zone, span) : []) {
      if ((await change.record(draft)) === null) return
    }
  }
  // «Соединить» и «Перенести» — у выбранного знака: выбор сменили или сняли — режима нет.
  const [pick, setPick] = useState<(MapPick & { at: string | undefined }) | null>(null)
  const picking = editable && pick?.at === element ? pick : null
  const kindOf = (node: string) => content.nodes.find(({ id }) => id === node)?.type
  // Меню знака открыли правой кнопкой мыши или клавишами: у кнопок выбранного знака «Ещё» раскрыто. n — каждый раз
  // новое, чтобы меню у того же знака открылось снова.
  const [menu, setMenu] = useState<{ node: string; n: number } | null>(null)
  const chosen = element === undefined ? null : elementAt(content, element)
  // Элемент неразобранной правки агента заперт: его меняют после разбора правки.
  const held = chosen !== null && data.locked.includes(refOf(map, chosen))
  const undoable = change.unwritten || change.last !== null

  // Отмена: незаписанную правку снимает, как «Отменить правку», иначе отменяет последнюю записанную. Отказ кабинет
  // говорит уведомлением, и «Повторить» в нём отменяет снова.
  function undo() {
    if (change.unwritten) {
      change.discard()
      return
    }
    // Удалили ветку комментариев позже последней правки — Ctrl+Z возвращает ветку.
    if (restoreRemoved(client, project, map)) return
    void change.undo().then((failure) => {
      if (failure === null) return
      if (failure === 'undo-unavailable') {
        showToast(t('karta.holst.undo-unavailable.toast'))
        return
      }
      showToast(t('karta.holst.undo-failed.toast', { cause: undoCause(failure) }), {
        label: t('karta.holst.undo-failed-retry.action'),
        run: undo,
      })
    })
  }

  const open = (next: SideView | null) => {
    setBack(null)
    setView(next)
  }

  // Ctrl+Z (на Mac — Cmd+Z) — по коду клавиши, в любой раскладке; в поле ввода клавиша у поля. «/» на карте открывает
  // поиск и ставит курсор в поле.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (isSearchKey(event)) {
      event.preventDefault()
      setBack(event.target instanceof HTMLElement ? event.target : null)
      if (view === 'search') document.getElementById(SEARCH_FIELD_ID)?.focus()
      else setView('search')
      return
    }
    const chord = (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey
    if (!chord || event.code !== 'KeyZ' || typing(event.target)) return
    event.preventDefault()
    undo()
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    document.addEventListener('keydown', listen)
    return () => document.removeEventListener('keydown', listen)
  }, [])

  const select = (selection: MapSelection | null) => {
    setMenu(null)
    setFrom(null)
    // Вид справа уступает выбору: знак открывает свою панель, а Esc и пустое место сначала закрывают вид.
    if (view !== null) {
      setView(null)
      if (selection === null) return
    }
    const next = selection ? elementOf(content, selection) : undefined
    // Переход на тот же адрес заново загрузил бы проект, и сбой этой загрузки закрыл бы карту.
    if (next === element) return
    void navigate(
      next === undefined
        ? { to: '/projects/$project/maps/$map', params: { project, map } }
        : {
            to: '/projects/$project/maps/$map/elements/$element',
            params: { project, map, element: next },
          },
    )
  }

  // Строка вида открывает элемент: вид уступает панели элемента, а «←» над ней помнит список.
  const openFrom = (list: SideView, address: string) => {
    open(null)
    setFrom(list)
    void navigate({
      to: '/projects/$project/maps/$map/elements/$element',
      params: { project, map, element: address },
    })
  }

  // Отметка у знака ведёт к его первой открытой ветке: панель раскрывает «Комментарии» и прокручивает к ней.
  const openTalk = (id: string) => {
    const talk = signs.get(id)
    const address = talk ? addressOf(talk.ref) : null
    if (!talk || address === null) return
    useCommentsUi.setState({
      target: { where: `${project}/${map}`, home: talk.ref, id: talk.first },
    })
    setFrom(null)
    setView(null)
    if (address === element) return
    void navigate({
      to: '/projects/$project/maps/$map/elements/$element',
      params: { project, map, element: address },
    })
  }

  // Правка — одна на холст, кнопки у знака и панель элемента: отмена знает правки отовсюду.
  return (
    <MapEditProvider
      map={map}
      editable={editable && !held}
      held={held}
      change={change}
      begin={(kind, node) => setPick({ kind, node, at: element })}
    >
      <h1 className="sr-only">Карта «{name}»</h1>
      <RelationRetry project={project} map={map} />
      <MapLines data={data} live={live} archived={archived} where={{ project, map }} />
      <MapCanvas
        name={name}
        slug={map}
        place={`${project}/${map}`}
        map={content}
        selected={selectionOf(content, element)}
        onSelect={select}
        edit={
          writable && (
            <IconButton
              label={t('karta.pravka-karty.undo.tooltip')}
              data-tip={t(
                undoable
                  ? 'karta.pravka-karty.undo-keys.tooltip'
                  : 'karta.pravka-karty.undo.tooltip',
              )}
              data-tool=""
              tabIndex={-1}
              aria-keyshortcuts="Control+Z Meta+Z"
              disabled={!undoable}
              onClick={undo}
            >
              <Icon>
                <path d="M9 14l-4 -4l4 -4" />
                <path d="M5 10h11a4 4 0 1 1 0 8h-1" />
              </Icon>
            </IconButton>
          )
        }
        tools={sideViewTools(view, open, {
          ...(!readOnly && {
            comments: {
              label: t('karta.holst.comments-open.tooltip', { count: talks }),
              count: talks,
            },
          }),
          findings: {
            label:
              review > 0
                ? t('karta.holst.findings-open.tooltip', { ...counts })
                : t('karta.holst.findings-open.action'),
            count: review,
          },
        })}
        onAdd={editable ? add : undefined}
        onRecord={editable ? change.record : undefined}
        notice={noticeOf(change, { project, map })}
        pick={picking}
        onConnect={(from, to) => {
          setPick(null)
          void change.record(connectDraft(map, from, to))
        }}
        onMove={(node, place) => {
          setPick(null)
          const kind = kindOf(node)
          if (kind) void change.record(moveDraft(map, kind, node, place))
        }}
        onSpan={(zone, span) => {
          setPick(null)
          void respan(zone, span)
        }}
        onPickCancel={() => setPick(null)}
        near={
          chosen &&
          'node' in chosen &&
          (held ? (
            <HeldNote where={{ project, map }} />
          ) : (
            <SignTools
              key={`${chosen.node.id} ${menu?.n ?? 0}`}
              element={chosen}
              menu={menu?.node === chosen.node.id}
              onLeave={() => select(null)}
            />
          ))
        }
        onSignMenu={(id) => {
          select({ kind: 'node', id })
          setMenu({ node: id, n: (menu?.n ?? 0) + 1 })
        }}
        talks={
          readOnly ? undefined : new Map([...signs].map(([id, { count }]) => [id, count] as const))
        }
        onTalk={openTalk}
        foot={(width) => (
          <MapSheetFoot
            map={content}
            channels={samplesOf(content)}
            width={width}
            view={view}
            where={{ project, map }}
            onOpen={(next, from) => {
              setBack(from)
              setView(next)
            }}
          />
        )}
      />
      {signing && (
        <SignatureDialog
          reason="first"
          onClose={() => setUnsigned(change.failed)}
          onSet={() => {
            setUnsigned(change.failed)
            void change.retry()
          }}
        />
      )}
      {view === null ? (
        <SideViewReturnContext
          value={{
            from,
            open: (next) => {
              setFrom(null)
              open(next)
            },
          }}
        >
          <Outlet />
        </SideViewReturnContext>
      ) : (
        <MapSideViews
          view={view}
          map={content}
          channels={samplesOf(content)}
          query={query}
          onQuery={setQuery}
          onOpen={select}
          back={back}
          views={{
            comments: {
              count: talks,
              body: (
                <MapCommentsView
                  project={project}
                  map={map}
                  content={content}
                  comments={comments.data}
                  onOpen={(address) => openFrom('comments', address)}
                />
              ),
            },
            findings: {
              count: review,
              body: (
                <MapReviewView
                  data={data}
                  findings={findings}
                  onAnswer={answer}
                  readOnly={readOnly}
                  onOpenElement={(address) => openFrom('findings', address)}
                  onOpenChanges={() =>
                    void navigate({
                      to: '/projects/$project/maps/$map/changes',
                      params: { project, map },
                    })
                  }
                />
              ),
            },
          }}
          onClose={() => open(null)}
        />
      )}
    </MapEditProvider>
  )
}

const ACTION =
  'flex-none h-control px-4 rounded-control border border-strong bg-transparent text-body text-primary no-underline cursor-pointer hover:bg-control-hover active:bg-control-active inline-flex items-center'

type MapChange = ReturnType<typeof useMapChange>

interface Where {
  project: string
  map: string
}

// Причина у знака и действие к ней. final — повтор не поможет, правку только отменяют.
interface Cause {
  text: string
  extra?: ReactNode
  final?: boolean
}

// Причина словами от сервера — в середину фразы: первое предложение, со строчной буквы и без точки.
function reasonText(detail: string): string {
  const [first = ''] = detail.trim().split(/(?<=\.)\s/)
  const text = first.replace(/\.$/, '')
  return text.charAt(0).toLowerCase() + text.slice(1)
}

// Правку не записали — она лежит на карте: у знака причина, «Повторить» и «Отменить правку».
function noticeOf(change: MapChange, where: Where): SignNotice | null {
  const { failed } = change
  if (!failed || !change.unwritten) return null
  const { text, extra, final } = causeOf(failed, change, where)
  return {
    text,
    pending: true,
    actions: (
      <>
        {extra}
        {!final && (
          <button type="button" className={ACTION} onClick={() => void change.retry()}>
            {t('karta.holst.write-retry.action')}
          </button>
        )}
        <button type="button" className={ACTION} onClick={change.discard}>
          {t('karta.holst.write-undo.action')}
        </button>
      </>
    ),
  }
}

function causeOf(failed: ChangeFailed, change: MapChange, where: Where): Cause {
  const refresh = (then: () => void) => (
    <button type="button" className={ACTION} onClick={then}>
      {t('karta.holst.write-refresh.action')}
    </button>
  )
  const version = (text: string) => (
    <Link to="/projects/$project/maps/$map/version" params={where} className={ACTION}>
      {text}
    </Link>
  )
  switch (failed.reason) {
    case 'stale':
    case 'reloaded':
    case 'changed':
      return {
        text: t('karta.holst.write-conflict.inline-message', {
          cause: failed.reason === 'reloaded' ? 'files' : 'other',
        }),
        extra: refresh(() => void change.refresh()),
      }
    case 'reference':
    case 'missing': {
      // Того, к чему правка относится, на карте сервера уже нет: правку некуда записать — обновить значит снять её.
      const removed = failed.reason === 'missing' && ['edit', 'move'].includes(failed.action)
      return {
        text: removed
          ? t('karta.holst.write-removed.inline-message')
          : t('karta.holst.write-reference-gone.inline-message'),
        extra: refresh(() => {
          change.discard()
          void change.refresh()
        }),
      }
    }
    case 'rejected':
      return failed.detail === undefined
        ? { text: t('karta.holst.error-action.inline-message') }
        : {
            text: t('karta.holst.write-rejected.inline-message', {
              reason: reasonText(failed.detail),
            }),
          }
    case 'check-failed':
      return { text: t('karta.holst.write-check-failed.inline-message') }
    case 'locked':
      return {
        text: t('karta.holst.locked.inline-message'),
        extra: (
          <Link to="/projects/$project/maps/$map/changes" params={where} className={ACTION}>
            {t('karta.holst.locked-open.link')}
          </Link>
        ),
      }
    case 'stable':
      return {
        text: t('karta.holst.read-only-stable.inline-message'),
        extra: version(t('karta.holst.read-only-version.link')),
      }
    case 'read-only':
      // Только чтение даёт лишь опись встроенного проекта, а её карты правимые: слов нет, правку только отменяют.
      return { text: '', final: true }
    case 'files':
    case 'files-invalid':
      return {
        text: t('karta.holst.files-changed.inline-message'),
        extra: version(t('karta.holst.files-changed-version.link')),
        final: failed.reason === 'files-invalid',
      }
    case 'map-missing':
      return {
        text: t('karta.holst.error-load.inline-message', {
          reason: reasonText(failed.detail ?? t('karta.holst.not-found.title')),
        }),
        extra: (
          <Link to="/projects/$project" params={{ project: where.project }} className={ACTION}>
            {t('karta.holst.error-to-maps.link')}
          </Link>
        ),
      }
    default:
      return { text: t('karta.holst.error-action.inline-message') }
  }
}

const REFRESH = (
  <>
    <path d="M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4" />
    <path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4" />
  </>
)

interface Line {
  key: string
  text: string
  more?: string | undefined
  link?: ReactNode
}

// Строки над холстом — о карте целиком: связь, доступ и файлы; холст под ними сдвигается вниз. Обновление дольше
// мгновения — плашкой поверх холста: карта под ней не прыгает.
function MapLines({
  data,
  live,
  archived,
  where,
}: {
  data: XpmMapResponse
  live: MapLive
  archived: boolean
  where: Where
}) {
  const { folder } = data
  const version = (label: string) => (
    <TextLink to="/projects/$project/maps/$map/version" params={where}>
      {label}
    </TextLink>
  )
  const lines: Line[] = []
  if (archived) {
    lines.push({ key: 'access', text: t('karta.holst.read-only-archived.inline-message') })
  } else if (folder.access === 'read-only') {
    lines.push({ key: 'access', text: t('karta.holst.read-only-builtin.inline-message') })
  } else if (data.status === 'stable') {
    lines.push({
      key: 'access',
      text: t('karta.holst.read-only-stable.inline-message'),
      link: version(t('karta.holst.read-only-version.link')),
    })
  }
  if (folder.sync === 'changed' || folder.sync === 'missing') {
    lines.push({
      key: 'files',
      text: t('karta.holst.files-changed.inline-message'),
      link: version(t('karta.holst.files-changed-version.link')),
    })
  }
  if (folder.files_write === 'closed') {
    lines.push({ key: 'folder', text: t('karta.holst.read-only-folder.inline-message') })
  } else if (folder.files_write === 'unavailable') {
    lines.push({ key: 'folder', text: t('karta.holst.folder-unavailable.inline-message') })
  }
  return (
    <div className="relative flex-none">
      {live.stale && !live.offline && <StaleBanner where={where} retry={live.retry} />}
      {(live.offline || lines.length > 0) && (
        <div className="flex flex-col gap-2 py-2 px-4">
          {live.offline && <OfflineLine where={where} />}
          {lines.map((line) => (
            <MapAlert key={line.key} line={line} />
          ))}
        </div>
      )}
      <RefreshChip where={where} />
    </div>
  )
}

function MapAlert({ line }: { line: Line }) {
  return (
    <div className="max-w-text-max">
      <Alert tone="info" title={t('app.shell.alert-info.label')} role="status">
        <p>{line.text}</p>
        {line.more !== undefined && <p className="text-secondary">{line.more}</p>}
        {line.link !== undefined && <p>{line.link}</p>}
      </Alert>
    </div>
  )
}

// Время карты на экране — только у строк, которым оно нужно: опрос перерисовывает их, а не холст.
function OfflineLine({ where }: { where: Where }) {
  const time = writtenTime(useMapShownAt(where.project, where.map))
  const line = {
    key: 'offline',
    text: t('karta.holst.offline.inline-message'),
    more: t('karta.holst.offline-view.inline-message', { time }),
  }
  return <MapAlert line={line} />
}

function StaleBanner({ where, retry }: { where: Where; retry: () => void }) {
  const time = writtenTime(useMapShownAt(where.project, where.map))
  return (
    <Banner icon={REFRESH} action={{ label: t('karta.holst.stale-retry.action'), run: retry }}>
      {t('karta.holst.stale.banner', { time })}
    </Banner>
  )
}

// Плашка нажатий не перехватывает: знак под ней остаётся под рукой.
function RefreshChip({ where }: { where: Where }) {
  if (!useMapRefreshing(where.project, where.map)) return null
  return (
    <div className="pointer-events-none absolute top-full left-1/2 z-raised mt-4 py-1 px-3 -translate-x-1/2 rounded-control border border-subtle bg-raised shadow-overlay">
      <Spinner label={t('karta.holst.loading-refresh.status')} />
    </div>
  )
}

// Знак неразобранной правки агента: что мешает его менять и где эта правка.
function HeldNote({ where }: { where: Where }) {
  return (
    <div
      role="status"
      className="flex flex-col items-start gap-2 w-field p-3 rounded-sheet border border-strong bg-raised shadow-overlay"
    >
      <p className="m-0 text-body text-primary">{t('karta.holst.locked.inline-message')}</p>
      <TextLink to="/projects/$project/maps/$map/changes" params={where}>
        {t('karta.holst.locked-open.link')}
      </TextLink>
    </div>
  )
}

// Адрес элемента у сервера — им названы элементы, которые держат неразобранные правки агента. Линия — часть карты:
// её правка — правка карты целиком.
function refOf(map: string, element: MapElement): string {
  if (element.kind === 'link') return elementRef(map, 'map')
  if (element.kind === 'lane') return elementRef(map, 'lane', element.lane.id)
  return elementRef(map, element.kind, element.node.id)
}

// Элемент в адресе — «вид-id», вид — как в адресе сущности карты: у дорожки и узла id бывает одинаковым. У линии id —
// её концы через «>».
function elementOf(content: XpmMap, { kind, id }: MapSelection): string {
  if (kind === 'link' || kind === 'zone' || kind === 'corridor') return `${kind}-${id}`
  const node = kind === 'node' ? content.nodes.find((item) => item.id === id) : undefined
  return `${node?.type ?? 'lane'}-${id}`
}

function selectionOf(content: XpmMap, element = ''): MapSelection | null {
  const [, kind, id] = /^(lane|point|trigger|event|link|zone|corridor)-(.+)$/.exec(element) ?? []
  if (id === undefined) return null
  // Линии, зоны и коридоры, которых нет, холст просто не обведёт.
  if (kind === 'lane' || kind === 'link' || kind === 'zone' || kind === 'corridor')
    return { kind, id }
  return content.nodes.some((node) => node.type === kind && node.id === id)
    ? { kind: 'node', id }
    : null
}
