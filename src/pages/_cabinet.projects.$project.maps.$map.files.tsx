import type { QueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'

// Сущность карты — динамическим импортом: в начальный чанк она не входит, а запрос карты всё равно уходит вместе с
// загрузкой части экрана.
async function prefetchMap(client: QueryClient, project: string, map: string): Promise<void> {
  const { xpmMapQueryOptions } = await import('@/entities/xpm-map')
  await client.prefetchQuery(xpmMapQueryOptions(project, map))
}

// Лист файлов — в _cabinet.projects.$project.maps.$map.files.lazy.tsx: в начальный чанк он не входит.
export const Route = createFileRoute('/_cabinet/projects/$project/maps/$map/files')({
  staticData: { section: 'files' },
  // Карта грузится вместе с маршрутом и его не держит: ответ карты идёт рядом с частью экрана, а предзагрузка по
  // наведению на ссылку подтягивает и саму карту. Свежую карту кеш второй раз не спрашивает.
  loader: ({ context, params }) => {
    void prefetchMap(context.queryClient, params.project, params.map)
  },
})
