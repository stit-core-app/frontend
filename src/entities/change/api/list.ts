import { queryOptions } from '@tanstack/react-query'
import { mapPath } from '@/entities/project/@x/change'
import { apiClient } from '@/shared/api'
import { type ChangeState, type MapChanges, MapChangesSchema } from '../model/schema'

// Лист правок карты, давние сначала, до ста за раз: без отбора — весь журнал, с отбором — правки этих статусов.
// Ключ — под ключом карты: правка и разбор перечитывают карту по префиксу, а с ней и лист.
export const mapChangesQueryOptions = (
  project: string,
  map: string,
  states?: readonly ChangeState[],
) =>
  queryOptions({
    queryKey: ['xpm-map', project, map, 'changes', states ? states.join(',') : 'all'],
    queryFn: async ({ client, signal }): Promise<MapChanges> => {
      const filter = states ? `state=${encodeURIComponent(states.join(','))}&` : ''
      return MapChangesSchema.parse(
        await apiClient.get(`${await mapPath(client, project, map)}/changes?${filter}size=100`, {
          signal,
        }),
      ).data
    },
  })
