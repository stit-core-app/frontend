import type { XpmMap } from '@/entities/xpm-map'
import { passportRows } from './passport'

const PASSPORT: XpmMap['map'] = { name: 'Запись к врачу', modality: 'как есть', status: 'draft' }

describe('поля описания карты', () => {
  it('по порядку: система, цель, позиция, модальность, перспектива, начало и конец, контекст, авторы', () => {
    expect(
      passportRows({
        ...PASSPORT,
        authors: ['Аналитик проекта', 'Старший администратор'],
        context: 'Приёмы по ОМС и платно',
        boundary: { start: 'Появились симптомы', end: 'Заключение на руках' },
        perspective: 'путь героя',
        position: 'Руководитель сети',
        purpose: 'Увидеть, где теряются пациенты',
        system: 'Запись и приём пациентов',
      }),
    ).toEqual([
      { field: 'system', value: 'Запись и приём пациентов' },
      { field: 'purpose', value: 'Увидеть, где теряются пациенты' },
      { field: 'position', value: 'Руководитель сети' },
      { field: 'modality', value: 'как есть' },
      { field: 'perspective', value: 'путь героя' },
      { field: 'start', value: 'Появились симптомы' },
      { field: 'end', value: 'Заключение на руках' },
      { field: 'context', value: 'Приёмы по ОМС и платно' },
      { field: 'authors', value: ['Аналитик проекта', 'Старший администратор'] },
    ])
  })

  it('пустого поля нет: ни строки без текста, ни авторов без имён, ни границы без конца', () => {
    expect(
      passportRows({ ...PASSPORT, context: '', authors: [], boundary: { start: 'Симптомы' } }),
    ).toEqual([
      { field: 'modality', value: 'как есть' },
      { field: 'start', value: 'Симптомы' },
    ])
  })
})
