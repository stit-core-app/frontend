import { useQuery } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { useEffect } from 'react'
import { projectQueryOptions } from '@/entities/project'
import { useShellStore } from '../model/store'

// Где человек: проект и карта адреса, если они есть на сервере. Открытую карту оболочка запоминает — к ней ведёт
// «Карта» с экранов, где своей карты нет.
export function useHere() {
  const params = useParams({ strict: false })
  const { data } = useQuery({
    ...projectQueryOptions(params.project ?? ''),
    enabled: params.project !== undefined,
  })
  const project = data ?? undefined
  const map = project?.maps.find((item) => item.slug === params.map)

  const rememberMap = useShellStore((state) => state.rememberMap)
  const projectSlug = project?.slug
  const mapSlug = map?.slug
  useEffect(() => {
    if (projectSlug !== undefined && mapSlug !== undefined) {
      rememberMap({ project: projectSlug, map: mapSlug })
    }
  }, [projectSlug, mapSlug, rememberMap])

  return { project, map }
}
