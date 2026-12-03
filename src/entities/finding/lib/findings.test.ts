import type { Finding, MapFindings } from '../model/schema'
import { findingKey, sameFinding, withFinding } from './findings'

const finding = (code: string, state: Finding['state'], field?: string): Finding => ({
  kind: 'audit',
  code,
  ref: 'xpm:point:clinic/3',
  ...(field !== undefined && { field }),
  audit: 'xpm-audit',
  lens: 'point-cut',
  severity: 'предупреждение',
  title: code,
  at: '2026-12-03T01:40:00+03:00',
  state,
  closing: 'answer',
})

describe('ключ находки', () => {
  it('правило, адрес и поле; нет поля — то же, что пустое', () => {
    expect(sameFinding(finding('A', 'открыта'), finding('A', 'править'))).toBe(true)
    expect(sameFinding(finding('A', 'открыта'), finding('B', 'открыта'))).toBe(false)
    expect(sameFinding(finding('A', 'открыта', 'name'), finding('A', 'открыта'))).toBe(false)
    expect(
      sameFinding(finding('A', 'открыта'), {
        ...finding('A', 'открыта'),
        ref: 'xpm:point:clinic/4',
      }),
    ).toBe(false)
    expect(findingKey(finding('A', 'открыта', 'name'))).toBe('A xpm:point:clinic/3 name')
    expect(findingKey(finding('A', 'открыта'))).toBe('A xpm:point:clinic/3 ')
  })
})

describe('withFinding', () => {
  it('ответ встаёт на место находки, число без ответа считается заново', () => {
    const list: MapFindings = {
      open: 2,
      audits: [],
      findings: [finding('A', 'открыта'), finding('B', 'открыта'), finding('C', 'принята')],
    }

    const next = withFinding(list, finding('A', 'ложная'))

    expect(next.findings.map(({ code, state }) => `${code} ${state}`)).toEqual([
      'A ложная',
      'B открыта',
      'C принята',
    ])
    expect(next.open).toBe(1)
    expect(withFinding(next, finding('C', 'открыта')).open).toBe(2)
  })
})
