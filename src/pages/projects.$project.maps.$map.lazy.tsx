import { useQuery } from '@tanstack/react-query'
import { createLazyFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { ZodError } from 'zod'
import { type XpmMap, xpmMapQueryOptions } from '@/entities/xpm-map'
import { ApiError } from '@/shared/api'
import { PageHeader } from '@/shared/ui/page-header'
import { MapCanvas, type MapSelection } from '@/widgets/map-canvas'

export const Route = createLazyFileRoute('/projects/$project/maps/$map')({
  component: MapPage,
})

function MapPage() {
  const { project, map } = Route.useParams()
  const { data, error, refetch } = useQuery(xpmMapQueryOptions(project, map))

  // Карта на экране остаётся, даже если обновить её не вышло.
  if (data) return <OpenedMap key={`${project}/${map}`} content={data.content} />
  if (error instanceof ApiError && error.status === 404) {
    return (
      <PageHeader
        title="Карта не найдена"
        description="Возможно, в адресе опечатка или карты нет в этом проекте"
      />
    )
  }
  return (
    <>
      <h1 className="sr-only">Карта процесса</h1>
      {error ? (
        <div role="alert" className="flex items-center gap-4">
          <p>Кабинет не открыл карту: {reasonOf(error)}. Проект и его карты на месте</p>
          <button
            type="button"
            className="px-3 py-1 rounded-control border border-divider"
            onClick={() => void refetch()}
          >
            Повторить
          </button>
        </div>
      ) : (
        <p role="status">Карта открывается</p>
      )}
    </>
  )
}

function reasonOf(error: Error): string {
  if (error instanceof ApiError) return `сервер ответил кодом ${error.status}`
  if (error instanceof ZodError) return 'данные карты не подходят под её схему'
  return 'нет связи с сервером'
}

// Что выбрано, знает страница: рядом с холстом по этому выбору открывается панель элемента.
function OpenedMap({ content }: { content: XpmMap }) {
  const [selected, setSelected] = useState<MapSelection | null>(null)
  return (
    <>
      <h1 className="sr-only">Карта «{content.map.name}»</h1>
      <div className="h-[calc(100dvh-8rem)] min-h-96">
        <MapCanvas map={content} selected={selected} onSelect={setSelected} />
      </div>
    </>
  )
}
