import { createFileRoute } from '@tanstack/react-router'

// Холст общий для карты и её элемента: при открытии элемента он не размонтируется и сохраняет участок и масштаб,
// а экран элемента добавляет только панель справа. Холст — в _canvas.lazy.tsx: в начальный чанк он не входит.
export const Route = createFileRoute('/_cabinet/projects/$project/maps/$map/_canvas')({
  staticData: { canvas: true },
})
