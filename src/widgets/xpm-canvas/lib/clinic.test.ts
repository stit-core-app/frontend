import { type XpmMap, XpmMapResponseSchema } from '@/entities/xpm-map'
import { apiClient } from '@/shared/api'
import { db, setupMockApi } from '@/shared/lib/testing'
import { overlaps, sizeOf } from '../testing'
import { type Box, GAP, half, hits, near, type Size, segments } from './geometry'
import { layoutMap } from './layout'

setupMockApi('populated')

// Раскладка одна на все проверки: она дорогая и от порядка тестов не зависит.
let clinic: ReturnType<typeof layOutClinic> | undefined

async function clinicMap(): Promise<XpmMap> {
  const clinic = db.project.findFirst({ where: { org: { equals: 'clinic' } } })
  const response = await apiClient.get(`/projects/${clinic?.id}/maps/zapis-k-vrachu`)
  return XpmMapResponseSchema.parse(response).data.content
}

// Блоки разной высоты: у каждого узла своя, от 1,5 до 9,5 d.
function clinicSize(key: string): Size {
  if (!key.startsWith('label:')) return sizeOf(key)
  const sum = [...key].reduce((total, letter) => total + letter.charCodeAt(0), 0)
  return [8, 1.5 + (sum % 9)]
}

async function layOutClinic() {
  const map = await clinicMap()
  return { map, layout: layoutMap(map, clinicSize) }
}

const clinicLayout = () => {
  clinic ??= layOutClinic()
  return clinic
}

describe('учебная карта клиники', () => {
  it('раскладывается целиком: все узлы, линии, подписи, зоны и коридор', async () => {
    const { map, layout } = await clinicLayout()
    const rows = map.nodes.flatMap((node) => node.table?.rows ?? []).filter((row) => row.to)
    const count = (kind: string) => layout.texts.filter((text) => text.kind === kind).length
    const links = map.links ?? []

    expect(layout.missed).toEqual([])
    expect(layout.nodes.map(({ node }) => node.id)).toEqual(map.nodes.map((node) => node.id))
    expect(layout.lines).toHaveLength(links.length + rows.length)
    expect(layout.legs).toHaveLength(2)
    expect(count('stage')).toBe(5)
    expect(count('row')).toBe(2)
    expect(count('line') + count('branch')).toBe(
      links.filter((link) => link.label).length + rows.filter((row) => row.label).length,
    )
    expect(count('channel')).toBe(links.filter((link) => link.channel).length)
    expect(count('delay')).toBe(1)
    expect(layout.zones.map((zone) => [zone.id, zone.unknown])).toEqual([
      ['z1', false],
      ['z2', true],
    ])
    expect(layout.corridors).toHaveLength(1)
  })

  it('ветки развилки «Нужны анализы?» подписаны строками таблицы — сразу за таблицей', async () => {
    const { layout } = await clinicLayout()
    const branches = layout.lines
      .filter(({ wire }) => wire.from === 'Т3' && wire.row !== null)
      .map(({ wire, points }) => ({
        row: wire.row,
        label: wire.label,
        left: layout.texts.find(({ kind, key }) => kind === 'branch' && key === String(wire.n))
          ?.box[0],
        start: points[0]?.[0],
      }))

    expect(branches.map(({ row, label }) => [row, label]).toSorted()).toEqual([
      [0, 'Нет'],
      [1, 'По ОМС'],
      [2, 'Платно'],
    ])
    expect(branches.every(({ left, start }) => left !== undefined && left === start)).toBe(true)
  })

  it('подписи не лежат друг на друге и на знаках', async () => {
    const { layout } = await clinicLayout()

    expect(overlaps(layout)).toEqual([])
  })

  it('подписи рядом с линиями не лежат ни на одной из них', async () => {
    const { layout } = await clinicLayout()
    const beside = layout.texts.filter(({ kind }) => !['line', 'branch', 'stage'].includes(kind))
    const crossed = layout.lines.flatMap(({ wire, points }) =>
      beside
        .filter(({ box }) => segments(points).some((part) => hits(part, box)))
        .map(({ kind, key }) => `${wire.from} → ${wire.to}: ${kind} ${key}`),
    )

    expect(crossed).toEqual([])
  })

  it('ток идёт слева направо, прямыми отрезками и мимо чужих знаков и блоков', async () => {
    const { layout } = await clinicLayout()
    const places = new Map(layout.nodes.map((place) => [place.node.id, place]))
    const blocks = layout.nodes.map(({ node, x, y, strip }): [string, Box] => {
      const [width, height] = clinicSize(`label:${node.id}`)
      const side = x + half(node)
      return [node.id, strip ? [x, y, x, y] : [side, y + GAP, side + width, y + GAP + height]]
    })
    const problems = layout.lines
      .filter(({ wire }) => wire.kind === 'flow')
      .flatMap(({ wire, points }) => {
        const name = `${wire.from} → ${wire.to}`
        const parts = segments(points)
        const skewed = parts.some(([a, b]) => !near(a[0], b[0]) && !near(a[1], b[1]))
        const backward =
          !wire.back && Number(places.get(wire.from)?.x) >= Number(places.get(wire.to)?.x)
        const crossed = blocks.filter(([, box]) => parts.some((part) => hits(part, box, -0.01)))
        return [
          ...(skewed ? [`${name}: наклон`] : []),
          ...(backward ? [`${name}: справа налево`] : []),
          ...crossed.map(([id]) => `${name}: через блок ${id}`),
        ]
      })

    expect(problems).toEqual([])
  })

  it('узлы стоят в своих дорожках, дорожки — друг под другом до низа карты', async () => {
    const { map, layout } = await clinicLayout()
    const outside = layout.nodes.filter(({ node, y, strip }) => {
      const lane = layout.lanes.find(({ id }) => id === node.lane)
      return strip === null && (y <= Number(lane?.top) || y >= Number(lane?.bottom))
    })

    expect(outside).toEqual([])
    expect(layout.lanes.map(({ id }) => id)).toEqual(map.lanes.map(({ id }) => id))
    expect(layout.lanes.slice(1).map(({ top }) => top)).toEqual(
      layout.lanes.slice(0, -1).map(({ bottom }) => bottom),
    )
    expect(layout.lanes.at(-1)?.bottom).toBe(layout.height)
  })
})
