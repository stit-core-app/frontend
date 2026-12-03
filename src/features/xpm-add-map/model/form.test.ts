import { EMPTY, newMapOf, problemsOf, relationOf } from './form'

describe('окно «Добавить карту» — поля', () => {
  it('до «Добавить» — только длина; после — ещё пустое обязательное и пара той же модальности', () => {
    const long = {
      ...EMPTY,
      purpose: 'ц'.repeat(301),
      start: 'н'.repeat(161),
      context: 'к'.repeat(300),
    }

    expect(problemsOf(long, undefined, false)).toEqual(['purpose', 'start'])
    expect(problemsOf({ ...long, end: 'к'.repeat(161) }, 'как есть', true)).toEqual([
      'name',
      'modality',
      'purpose',
      'start',
      'end',
    ])
    const filled = { ...EMPTY, name: 'Выписка рецепта', modality: 'как есть' as const }
    expect(problemsOf(filled, 'как есть', true)).toEqual(['relation'])
    expect(problemsOf(filled, 'как будет', true)).toEqual([])
    expect(problemsOf({ ...filled, name: '   ' }, undefined, true)).toEqual(['name'])
  })

  it('пара — адрес карты, точка — карта и id; другое — без связи', () => {
    expect(relationOf('pair:dozvon-v-kliniku')).toEqual({ kind: 'pair', map: 'dozvon-v-kliniku' })
    expect(relationOf('point:zapis-k-vrachu/13.1')).toEqual({
      kind: 'point',
      map: 'zapis-k-vrachu',
      id: '13.1',
    })
    expect(relationOf('point:zapis-k-vrachu')).toBeUndefined()
    expect(relationOf(undefined)).toBeUndefined()
  })

  it('тело новой карты: пустое необязательное не уходит, граница — какая есть, пара — адресом, точка — нет', () => {
    const draft = { ...EMPTY, name: ' Выписка рецепта ', end: ' Рецепт у пациента ', context: '  ' }

    expect(newMapOf(draft, 'как будет', { kind: 'pair', map: 'vypiska' })).toEqual({
      name: 'Выписка рецепта',
      modality: 'как будет',
      boundary: { end: 'Рецепт у пациента' },
      pair: 'vypiska',
    })
    expect(
      newMapOf({ ...draft, purpose: 'Быстрее', start: 'Просьба' }, 'гибрид', {
        kind: 'point',
        map: 'zapis-k-vrachu',
        id: '1',
      }),
    ).toEqual({
      name: 'Выписка рецепта',
      modality: 'гибрид',
      purpose: 'Быстрее',
      boundary: { start: 'Просьба', end: 'Рецепт у пациента' },
    })
  })
})
