import { createFileRoute } from '@tanstack/react-router'
import { xpmMapQueryOptions } from '@/entities/xpm-map'

// Холст общий для карты и её элемента: при открытии элемента он не размонтируется и сохраняет участок и масштаб,
// а экран элемента добавляет только панель справа. Холст — в _canvas.lazy.tsx: в начальный чанк он не входит.
export const Route = createFileRoute('/_cabinet/projects/$project/maps/$map/_canvas')({
  staticData: { canvas: true },
  // Карта грузится вместе с маршрутом и его не держит: ответ карты идёт рядом с частью экрана, а предзагрузка по
  // наведению на ссылку подтягивает и саму карту. Свежую карту кеш второй раз не спрашивает.
  loader: ({ context, params }) => {
    void context.queryClient.prefetchQuery(xpmMapQueryOptions(params.project, params.map))
  },
})
