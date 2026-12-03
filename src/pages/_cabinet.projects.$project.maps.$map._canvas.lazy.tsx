import { useQuery } from '@tanstack/react-query'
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
import { ZodError } from 'zod'
import type { ChangeFailed } from '@/entities/change'
import {
  elementAt,
  useMapChange,
  type XpmMap,
  type XpmMapResponse,
  xpmMapQueryOptions,
} from '@/entities/xpm-map'
import { connectDraft, MapEditProvider, moveDraft, SignTools } from '@/features/element-edit'
import { addedNodeId, type NewNode, newNodeDraft } from '@/features/xpm-add-element'
import { RelationRetry } from '@/features/xpm-add-map'
import { ApiError } from '@/shared/api'
import { t } from '@/shared/i18n'
import { whenIdle } from '@/shared/lib'
import { showToast } from '@/shared/ui/toast'
import {
  CHANNEL_ICONS,
  channelChip,
  MapCanvas,
  type MapPick,
  type MapSelection,
  type SignNotice,
} from '@/widgets/xpm-canvas'
import {
  type LegendChannel,
  MapSideViews,
  type SideView,
  sideViewTools,
} from '@/widgets/xpm-side-views'

const mapRoute = getRouteApi('/_cabinet/projects/$project/maps/$map')

export const Route = createLazyFileRoute('/_cabinet/projects/$project/maps/$map/_canvas')({
  component: CanvasLayout,
})

function CanvasLayout() {
  const { name } = mapRoute.useLoaderData()
  const { project, map } = mapRoute.useParams()
  const { data, error, refetch } = useQuery(xpmMapQueryOptions(project, map))

  // Карта на экране остаётся, даже если обновить её не вышло.
  if (data) return <OpenedMap key={`${project}/${map}`} data={data} />
  if (error instanceof ApiError && error.status === 404) {
    return (
      <Sheet>
        <h1 className="m-0 text-title-lg">Карта не найдена</h1>
        <p className="mt-3 text-secondary">
          Возможно, в адресе опечатка или карты нет в этом проекте
        </p>
      </Sheet>
    )
  }
  // Сеанс закончился — «Повторить» не поможет: экран ошибки кабинета ведёт на вход и обратно.
  if (error instanceof ApiError && error.status === 401) throw error
  return (
    <Sheet>
      <h1 className="sr-only">Карта «{name}»</h1>
      {error ? (
        <div role="alert" className="flex items-center gap-4">
          <p className="m-0">
            Кабинет не открыл карту: {reasonOf(error)}. Проект и его карты на месте
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="flex-none h-control px-4 rounded-control border border-strong text-primary cursor-pointer hover:bg-control-hover active:bg-control-active"
          >
            Повторить
          </button>
        </div>
      ) : (
        <p role="status" className="m-0 text-secondary">
          Карта открывается
        </p>
      )}
    </Sheet>
  )
}

// Клавиши, которые поле ввода оставляет себе.
const FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (FIELDS.has(target.tagName) || target.isContentEditable)

// Пока карты нет, у листа свои поля и прокрутка: каркас полотна их не даёт.
function Sheet({ children }: { children: ReactNode }) {
  return <div className="h-full p-page overflow-auto">{children}</div>
}

function reasonOf(error: Error): string {
  if (error instanceof ApiError) return `сервер ответил кодом ${error.status}`
  if (error instanceof ZodError) return 'данные карты не подходят под её схему'
  return 'нет связи с сервером'
}

// Образцы плашек для легенды — первые каналы карты: слово и значок даёт правило полотна.
function samplesOf(content: XpmMap): LegendChannel[] {
  return (content.channels ?? []).slice(0, 2).map((channel) => {
    const { word, icon } = channelChip(channel)
    return { word, icon: CHANNEL_ICONS[icon] }
  })
}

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
  const change = useMapChange(project, map)
  // Править можно черновик в папке на запись: устойчивую и встроенную карты только читают. Пока правка не записана,
  // новой не начинают — сначала её повторяют или отменяют.
  const editable = data.folder.access === 'editable' && data.status === 'draft' && !change.unwritten
  const add = async (node: NewNode) => addedNodeId(await change.record(newNodeDraft(map, node)))
  // «Соединить» и «Перенести» — у выбранного знака: выбор сменили или сняли — режима нет.
  const [pick, setPick] = useState<(MapPick & { at: string | undefined }) | null>(null)
  const picking = editable && pick?.at === element ? pick : null
  const kindOf = (node: string) => content.nodes.find(({ id }) => id === node)?.type
  // Меню знака открыли правой кнопкой мыши или клавишами: у кнопок выбранного знака «Ещё» раскрыто. n — каждый раз
  // новое, чтобы меню у того же знака открылось снова.
  const [menu, setMenu] = useState<{ node: string; n: number } | null>(null)
  const chosen = element === undefined ? null : elementAt(content, element)

  // Ctrl+Z (на Mac — Cmd+Z) — по коду клавиши, в любой раскладке; в поле ввода клавиша у поля. Незаписанную правку
  // снимает, как «Отменить правку», иначе отменяет последнюю записанную.
  const onUndoKey = useEffectEvent((event: KeyboardEvent) => {
    const chord = (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey
    if (!chord || event.code !== 'KeyZ' || typing(event.target)) return
    event.preventDefault()
    if (change.unwritten) {
      change.discard()
      return
    }
    void change.undo().then((failure) => {
      if (failure === 'undo-unavailable') showToast(t('karta.holst.undo-unavailable.toast'))
    })
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onUndoKey(event)
    document.addEventListener('keydown', listen)
    return () => document.removeEventListener('keydown', listen)
  }, [])

  const select = (selection: MapSelection | null) => {
    setMenu(null)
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

  // Правка — одна на холст, кнопки у знака и панель элемента: отмена знает правки отовсюду.
  return (
    <MapEditProvider
      map={map}
      editable={editable}
      change={change}
      begin={(kind, node) => setPick({ kind, node, at: element })}
    >
      <h1 className="sr-only">Карта «{name}»</h1>
      <RelationRetry project={project} map={map} />
      <MapCanvas
        name={name}
        slug={map}
        map={content}
        selected={selectionOf(content, element)}
        onSelect={select}
        tools={sideViewTools(view, setView)}
        onPassport={() => setView('summary')}
        onAdd={editable ? add : undefined}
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
        onPickCancel={() => setPick(null)}
        near={
          chosen &&
          'node' in chosen && (
            <SignTools
              key={`${chosen.node.id} ${menu?.n ?? 0}`}
              element={chosen}
              menu={menu?.node === chosen.node.id}
              onLeave={() => select(null)}
            />
          )
        }
        onSignMenu={(id) => {
          select({ kind: 'node', id })
          setMenu({ node: id, n: (menu?.n ?? 0) + 1 })
        }}
      />
      {view === null ? (
        <Outlet />
      ) : (
        <MapSideViews
          view={view}
          map={content}
          channels={samplesOf(content)}
          onClose={() => setView(null)}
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

// Элемент в адресе — «вид-id», вид — как в адресе сущности карты: у дорожки и узла id бывает одинаковым. У линии id —
// её концы через «>».
function elementOf(content: XpmMap, { kind, id }: MapSelection): string {
  if (kind === 'link') return `link-${id}`
  const node = kind === 'node' ? content.nodes.find((item) => item.id === id) : undefined
  return `${node?.type ?? 'lane'}-${id}`
}

function selectionOf(content: XpmMap, element = ''): MapSelection | null {
  const [, kind, id] = /^(lane|point|trigger|event|link)-(.+)$/.exec(element) ?? []
  if (id === undefined) return null
  // Линии, которой нет, холст просто не обведёт.
  if (kind === 'lane' || kind === 'link') return { kind, id }
  return content.nodes.some((node) => node.type === kind && node.id === id)
    ? { kind: 'node', id }
    : null
}
