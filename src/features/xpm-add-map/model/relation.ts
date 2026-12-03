import type { QueryClient } from '@tanstack/react-query'
import { create } from 'zustand'
import { recordChange } from '@/entities/change'
import { mapPath } from '@/entities/project'
import { xpmMapQueryKey, xpmMapQueryOptions } from '@/entities/xpm-map'

export interface LinkedPoint {
  map: string
  id: string
  name: string
}

interface Unlinked {
  project: string
  map: string
  point: LinkedPoint
}

// Связь точки с новой картой не записана: холст новой карты держит сообщение с «Повторить», пока она не запишется.
export const useUnlinked = create<{ unlinked: Unlinked | null }>()(() => ({ unlinked: null }))

// Вторая запись после новой карты: у точки другой карты поле map — адрес новой карты. Это правка той карты в её журнале,
// с её версией и отметкой загрузки.
export async function linkPoint(
  client: QueryClient,
  project: string,
  map: string,
  point: LinkedPoint,
): Promise<void> {
  try {
    const target = await client.fetchQuery({
      ...xpmMapQueryOptions(project, point.map),
      staleTime: 0,
    })
    await recordChange(
      await mapPath(client, project, point.map),
      {
        action: 'edit',
        target: { ref: `xpm:point:${point.map}/${point.id}`, field: 'map' },
        value: map,
      },
      { version: target.version, load: target.folder.loaded?.at ?? null },
      crypto.randomUUID(),
    )
    useUnlinked.setState({ unlinked: null })
    await client.invalidateQueries({ queryKey: xpmMapQueryKey(project, point.map) })
  } catch {
    useUnlinked.setState({ unlinked: { project, map, point } })
  }
}
