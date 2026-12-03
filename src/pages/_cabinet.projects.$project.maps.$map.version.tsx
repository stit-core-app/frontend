import { createFileRoute } from '@tanstack/react-router'

// Лист версии — в _cabinet.projects.$project.maps.$map.version.lazy.tsx: в начальный чанк он не входит.
export const Route = createFileRoute('/_cabinet/projects/$project/maps/$map/version')({})
