import { createFileRoute } from '@tanstack/react-router'
import { xpmMapQueryOptions } from '@/entities/xpm-map'

// Лист файлов — в _cabinet.projects.$project.maps.$map.files.lazy.tsx: в начальный чанк он не входит.
export const Route = createFileRoute('/_cabinet/projects/$project/maps/$map/files')({
  staticData: { section: 'files' },
  // Карта грузится вместе с маршрутом и его не держит: ответ карты идёт рядом с частью экрана, а предзагрузка по
  // наведению на ссылку подтягивает и саму карту. Свежую карту кеш второй раз не спрашивает.
  loader: ({ context, params }) => {
    void context.queryClient.prefetchQuery(xpmMapQueryOptions(params.project, params.map))
  },
})
