import type { XpmMap } from '@/entities/xpm-map'
import { mapSigns } from './signs'

const BASE: XpmMap = {
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [
    { id: 'p', name: 'Пациент', kind: 'актор' },
    { id: 'r', name: 'Регистратура', kind: 'агент' },
  ],
  nodes: [],
}

type Node = XpmMap['nodes'][number]

const point = (id: string, lane = 'p', more: Partial<Node> = {}): Node => ({
  id,
  type: 'point',
  lane,
  name: `Точка ${id}`,
  ...more,
})

describe('знаки этой карты', () => {
  it('пустая карта — ни одного знака', () => {
    expect(mapSigns(BASE)).toEqual({ nodes: [], lines: [], areas: [] })
  })

  it('узлы — по виду и признакам, событие одной строкой, в порядке нотации', () => {
    const map: XpmMap = {
      ...BASE,
      nodes: [
        { id: 'С1', type: 'event', lane: 'r', name: 'Старт', role: 'старт' },
        { id: 'С2', type: 'event', lane: 'r', name: 'Веха', role: 'веха' },
        {
          id: 'Т1',
          type: 'trigger',
          lane: 'p',
          name: 'Есть полис?',
          table: { columns: ['А'], rows: [] },
        },
        point('1', 'p', { control: 'вне контроля', optional: true, edge: 'начало' }),
        point('2', 'p', { joint: ['Опекун'], wip: true, edge: 'продолжение' }),
      ],
    }
    expect(mapSigns(map).nodes).toEqual([
      'sign-point',
      'sign-point-outside',
      'sign-point-optional',
      'sign-point-joint',
      'sign-wip',
      'sign-trigger',
      'sign-trigger-table',
      'sign-event',
      'sign-edge-start',
      'sign-edge-continue',
    ])
    expect(
      mapSigns({ ...map, nodes: [point('1', 'p', { control: 'вне контроля' })] }).nodes,
    ).toEqual(['sign-point-outside'])
  })

  it('линии: ток сплошной и штриховой, передача хода между дорожками, возврат, ветки без развилки, взаимодействия', () => {
    const map: XpmMap = {
      ...BASE,
      nodes: [
        point('1'),
        point('2'),
        point('3', 'r'),
        { id: 'Т1', type: 'trigger', lane: 'p', name: 'Развилка' },
        point('4'),
        point('5'),
      ],
      links: [
        { from: '1', to: '2', type: 'ток' },
        { from: '1', to: '3', type: 'ток', style: 'штриховая' },
        { from: '2', to: '1', type: 'ток', back: true },
        { from: 'Т1', to: '4', type: 'ток' },
        { from: 'Т1', to: '5', type: 'ток' },
        { from: '2', to: '3', type: 'взаимодействие', direction: 'направленное' },
        { from: '4', to: '3', type: 'взаимодействие', delay: { time: 'сутки' } },
      ],
    }
    expect(mapSigns(map).lines).toEqual([
      'line-flow-solid',
      'line-flow-dashed',
      'line-handover',
      'line-back',
      'line-parallel',
      'line-interaction-directed',
      'line-interaction-delay',
    ])

    // Ветки у развилки — не «параллельные», возврат ветку не добавляет; синхронное без задержки — «взаимодействие».
    const quiet: XpmMap = {
      ...map,
      links: [
        { from: 'Т1', to: '4', type: 'ток' },
        { from: 'Т1', to: '5', type: 'ток' },
        { from: '2', to: '1', type: 'ток', back: true },
        { from: '2', to: '4', type: 'ток' },
        { from: '4', to: '5', type: 'взаимодействие', direction: 'синхронное' },
      ],
    }
    expect(mapSigns(quiet).lines).toEqual(['line-flow-solid', 'line-back', 'line-interaction-sync'])
  })

  it('зоны: серая зона, белое пятно и коридор — когда они на карте есть', () => {
    const map: XpmMap = {
      ...BASE,
      nodes: [point('1'), { id: 'С1', type: 'event', lane: 'r', name: 'А' }],
      zones: [{ id: 'z1', kind: 'белое пятно', from: '1', to: '1' }],
      corridors: [{ id: 'k1', from: 'С1', event: 'С1' }],
    }
    expect(mapSigns(map).areas).toEqual(['area-blank', 'area-corridor'])
    expect(
      mapSigns({
        ...map,
        zones: [{ id: 'z2', kind: 'серая зона', from: '1', to: '1' }],
        corridors: [],
      }).areas,
    ).toEqual(['area-grey-zone'])
  })
})
