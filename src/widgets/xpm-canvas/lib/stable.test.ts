import { nextNodeId, type XpmMap, XpmMapResponseSchema } from '@/entities/xpm-map'
import { apiClient } from '@/shared/api'
import { db, setupMockApi } from '@/shared/lib/testing'
import { sizeOf } from '../testing'
import { layoutColumns } from './columns'
import { layoutMap } from './layout'
import { buildModel } from './model'
import { atFor, freeCells } from './place'

setupMockApi('authenticated')

async function clinicMap(): Promise<XpmMap> {
  const clinic = db.project.findFirst({ where: { org: { equals: 'klinika' } } })
  const response = await apiClient.get(`/projects/${clinic?.id}/maps/zapis-k-vrachu`)
  return XpmMapResponseSchema.parse(response).data.content
}

// Учебная карта клиники: дорожки со взаимодействиями между ними, столбцы с пропусками, коридор и зоны.
it('новая точка в любом свободном месте карты встаёт туда, куда поставили, а прежние узлы — в своих столбцах', async () => {
  const map = await clinicMap()
  const model = buildModel(map)
  const columns = layoutColumns(model)
  const cells = freeCells(
    model,
    layoutMap(map, (key) => sizeOf(key)),
  )
  const id = nextNodeId(map.nodes, 'point')

  const missed = cells.flatMap((cell) => {
    const draft = { id, type: 'point' as const, lane: cell.lane, name: 'Звонок' }
    const at = atFor(map, draft, cell.column)
    const after = layoutColumns(buildModel({ ...map, nodes: [...map.nodes, { ...draft, at }] }))
    const moved = [...columns].filter(([node, column]) => after.get(node) !== column)
    const landed = after.get(id)
    return landed === cell.column && moved.length === 0
      ? []
      : [
          `${cell.lane}:${cell.column} → ${landed}, сдвинуты ${moved.map(([node]) => node).join(' ')}`,
        ]
  })

  expect(cells.length).toBeGreaterThan(40)
  expect(missed).toEqual([])
})
