import type { Finding, MapFindings } from '../model/schema'

// Та же находка — по ключу: правило, адрес и поле.
export const sameFinding = (a: Finding, b: Pick<Finding, 'code' | 'ref' | 'field'>) =>
  a.code === b.code && a.ref === b.ref && (a.field ?? '') === (b.field ?? '')

export const findingKey = ({ code, ref, field }: Pick<Finding, 'code' | 'ref' | 'field'>) =>
  `${code} ${ref} ${field ?? ''}`

// Список после ответа: находка на своём месте с новым состоянием, без ответа — по состоянию «открыта».
export function withFinding(list: MapFindings, next: Finding): MapFindings {
  const findings = list.findings.map((item) => (sameFinding(item, next) ? next : item))
  return { ...list, findings, open: findings.filter(({ state }) => state === 'открыта').length }
}
