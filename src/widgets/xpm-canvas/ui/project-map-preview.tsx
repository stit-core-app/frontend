import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { xpmMapQueryOptions } from '@/entities/xpm-map'
import { MapPreview } from './map-preview'

interface ProjectMapPreviewProps {
  project: string
  map: string
  // Версия карты в списке карт проекта: у карты в кеше запросов она другая — карта запрашивается заново.
  version: number
}

// Миниатюра карты проекта. Карта — из кеша запросов, общего с окном карты: та же версия — без запроса, а нет её там —
// запросом, и окну карты она достанется готовой. Пока карты нет или запрос не удался — бумага рамки.
export function ProjectMapPreview({ project, map, version }: ProjectMapPreviewProps) {
  const { data, refetch } = useQuery({
    ...xpmMapQueryOptions(project, map),
    staleTime: Number.POSITIVE_INFINITY,
  })
  const behind = data !== undefined && data.version !== version
  useEffect(() => {
    if (behind) void refetch()
  }, [behind, refetch])
  return data ? <MapPreview map={data.content} /> : null
}
