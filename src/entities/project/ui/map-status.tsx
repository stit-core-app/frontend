import type { ProjectMap } from '../model/schema'

type MapStatusProps = Pick<ProjectMap, 'status' | 'readOnly'>

// Доступ важнее статуса: встроенную карту не правят, закрыта она или нет.
export function MapStatus({ status, readOnly }: MapStatusProps) {
  if (readOnly) return <>только чтение</>
  return status === 'stable' ? <>устойчивая</> : <>черновик</>
}
