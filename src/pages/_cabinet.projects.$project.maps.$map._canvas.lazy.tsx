import { useQuery } from '@tanstack/react-query'
import {
  createLazyFileRoute,
  getRouteApi,
  Outlet,
  useNavigate,
  useParams,
} from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import { ZodError } from 'zod'
import { type XpmMap, xpmMapQueryOptions } from '@/entities/xpm-map'
import { ApiError } from '@/shared/api'
import { CHANNEL_ICONS, channelChip, MapCanvas, type MapSelection } from '@/widgets/xpm-canvas'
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
  if (data) return <OpenedMap key={`${project}/${map}`} content={data.content} />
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
function OpenedMap({ content }: { content: XpmMap }) {
  const { name } = mapRoute.useLoaderData()
  const { project, map } = mapRoute.useParams()
  const { element } = useParams({ strict: false })
  const navigate = useNavigate()
  const [view, setView] = useState<SideView | null>(null)

  const select = (selection: MapSelection | null) => {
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

  return (
    <>
      <h1 className="sr-only">Карта «{name}»</h1>
      <MapCanvas
        name={name}
        map={content}
        selected={selectionOf(content, element)}
        onSelect={select}
        tools={sideViewTools(view, setView)}
        onPassport={() => setView('summary')}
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
    </>
  )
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
