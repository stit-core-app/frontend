import { useQueryClient } from '@tanstack/react-query'
import { useRecordChange } from '@/entities/change/@x/xpm-map'
import { applyChange, elementRef, sameTarget } from '../lib/apply-change'
import type { XpmMapResponse } from '../model/schema'
import { mapPath, xpmMapQueryKey } from './queries'

// Запись правок открытой карты: правка сразу на карте, на сервер — с версией и отметкой загрузки, которые видел
// кабинет. Отмена — своей последней записанной правки, действием над картой целиком.
export function useMapChange(project: string, map: string) {
  const client = useQueryClient()
  const change = useRecordChange<XpmMapResponse>({
    queryKey: xpmMapQueryKey(project, map),
    path: () => mapPath(client, project, map),
    seenOf: (data) => ({ version: data.version, load: data.folder.loaded?.at ?? null }),
    withVersion: (data, version) => ({ ...data, version }),
    apply: (data, draft) => ({ ...data, content: applyChange(data.content, draft) }),
    sameTarget: (before, now, draft) => sameTarget(before.content, now.content, draft),
  })
  return {
    ...change,
    // Отменять нечего — null.
    undo: () =>
      change.last === null
        ? Promise.resolve(null)
        : change.record({
            action: 'undo',
            target: { ref: elementRef(map, 'map') },
            value: change.last,
          }),
  }
}
