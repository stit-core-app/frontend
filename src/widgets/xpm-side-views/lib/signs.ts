import type { XpmMap } from '@/entities/xpm-map'

export type NodeSign =
  | 'sign-point'
  | 'sign-point-outside'
  | 'sign-point-optional'
  | 'sign-point-joint'
  | 'sign-wip'
  | 'sign-trigger'
  | 'sign-trigger-table'
  | 'sign-event'
  | 'sign-edge-start'
  | 'sign-edge-continue'

export type LineSign =
  | 'line-flow-solid'
  | 'line-flow-dashed'
  | 'line-handover'
  | 'line-back'
  | 'line-parallel'
  | 'line-interaction-sync'
  | 'line-interaction-directed'
  | 'line-interaction-delay'

export type AreaSign = 'area-grey-zone' | 'area-blank' | 'area-corridor'

export interface MapSigns {
  nodes: NodeSign[]
  lines: LineSign[]
  areas: AreaSign[]
}

const present = <T extends string>(rows: readonly (readonly [T, boolean])[]) =>
  rows.flatMap(([sign, shown]) => (shown ? [sign] : []))

// Стандартные знаки этой карты по группам, в порядке нотации: знака, которого на карте нет, в легенде нет. Событие —
// одной строкой: старт, веха и другие виды названы в подсказках у знаков на карте.
export function mapSigns(map: XpmMap): MapSigns {
  const { nodes, links = [], zones = [], corridors = [] } = map
  const points = nodes.filter((node) => node.type === 'point')
  const triggers = nodes.filter((node) => node.type === 'trigger')
  const flows = links.filter((link) => link.type === 'ток')
  const touches = links.filter((link) => link.type === 'взаимодействие')
  const laneOf = new Map(nodes.map((node) => [node.id, node.lane]))
  // Ветки идут разом, когда из узла без развилки выходит больше одного тока вперёд.
  const branches = (id: string) => flows.filter((link) => link.from === id && !link.back).length
  return {
    nodes: present([
      ['sign-point', points.some((node) => node.control !== 'вне контроля')],
      ['sign-point-outside', points.some((node) => node.control === 'вне контроля')],
      ['sign-point-optional', points.some((node) => node.optional)],
      ['sign-point-joint', points.some((node) => (node.joint?.length ?? 0) > 0)],
      ['sign-wip', nodes.some((node) => node.wip)],
      ['sign-trigger', triggers.length > 0],
      ['sign-trigger-table', triggers.some((node) => node.table !== undefined)],
      ['sign-event', nodes.some((node) => node.type === 'event')],
      ['sign-edge-start', nodes.some((node) => node.edge === 'начало')],
      ['sign-edge-continue', nodes.some((node) => node.edge === 'продолжение')],
    ]),
    lines: present([
      ['line-flow-solid', flows.some((link) => link.style !== 'штриховая')],
      ['line-flow-dashed', flows.some((link) => link.style === 'штриховая')],
      ['line-handover', flows.some((link) => laneOf.get(link.from) !== laneOf.get(link.to))],
      ['line-back', flows.some((link) => link.back)],
      ['line-parallel', nodes.some((node) => node.type !== 'trigger' && branches(node.id) > 1)],
      [
        'line-interaction-sync',
        touches.some((link) => link.direction !== 'направленное' && !link.delay),
      ],
      ['line-interaction-directed', touches.some((link) => link.direction === 'направленное')],
      ['line-interaction-delay', touches.some((link) => link.delay !== undefined)],
    ]),
    areas: present([
      ['area-grey-zone', zones.some((zone) => zone.kind === 'серая зона')],
      ['area-blank', zones.some((zone) => zone.kind === 'белое пятно')],
      ['area-corridor', corridors.length > 0],
    ]),
  }
}
