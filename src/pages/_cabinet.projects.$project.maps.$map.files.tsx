import { createFileRoute } from '@tanstack/react-router'

// Лист файлов — в _cabinet.projects.$project.maps.$map.files.lazy.tsx: в начальный чанк он не входит.
export const Route = createFileRoute('/_cabinet/projects/$project/maps/$map/files')({
  staticData: { section: 'files' },
})
