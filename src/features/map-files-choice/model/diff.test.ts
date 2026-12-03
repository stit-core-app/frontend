import { XpmMapSchema } from '@/entities/xpm-map'
import type { LoadPlan } from '../api/files'
import { canLoad, diffRows } from './diff'

const MAP = XpmMapSchema.parse({
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [{ id: 'patient', name: 'Пациент', kind: 'актор' }],
  nodes: [{ id: '1', type: 'point', lane: 'patient', name: 'Хочу к врачу!' }],
})

const plan = (more: Partial<LoadPlan> = {}): LoadPlan => ({
  case: 'load-or-overwrite',
  files: [],
  transfer: [],
  losses: [],
  ...more,
})

describe('разница кабинета и файлов', () => {
  it('перенос: у кабинета — значение по журналу, в стратегии — по файлу; где — имя и поле', () => {
    const rows = diffRows(
      MAP,
      plan({
        transfer: [
          {
            ref: 'xpm:point:zapis/1',
            field: 'name',
            op: 'изменение',
            before: 'Хочу к врачу!',
            after: 'Хочу к врачу',
          },
          { ref: 'xpm:lane:zapis/patient', op: 'добавление', after: { id: 'patient' } },
          { ref: 'xpm:event:zapis/1', field: 'name', op: 'добавление', after: 'Звонок' },
        ],
      }),
    )

    expect(rows).toEqual([
      {
        key: 't0',
        where: 'Хочу к врачу! · name',
        cabinet: 'Хочу к врачу!',
        strategy: 'Хочу к врачу',
      },
      { key: 't1', where: 'Пациент', cabinet: '—', strategy: '{"id":"patient"}' },
      // Вид в адресе важен: события 1 на карте нет, есть точка 1.
      { key: 't2', where: '1 · name', cabinet: '—', strategy: 'Звонок' },
    ])
  })

  it('потери — то, чего в файлах нет: в стратегии прочерк; значение — до или после', () => {
    const rows = diffRows(
      MAP,
      plan({
        losses: [
          { ref: 'xpm:point:zapis/7', op: 'удаление', before: 'Звонок' },
          { ref: 'xpm:point:zapis/1', field: 'note', op: 'добавление', after: 'Важно' },
        ],
      }),
    )

    expect(rows).toEqual([
      { key: 'l0', where: '7', cabinet: 'Звонок', strategy: '—' },
      { key: 'l1', where: 'Хочу к врачу! · note', cabinet: 'Важно', strategy: '—' },
    ])
  })

  it.each([
    ['load', true],
    ['load-or-overwrite', true],
    ['overwrite', false],
    ['diverged', false],
    ['missing', false],
    ['unchanged', false],
  ] as const)('перенос из файлов при «%s» — %s', (kind, can) => {
    expect(canLoad(plan({ case: kind }))).toBe(can)
  })
})
