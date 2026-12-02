import { message } from './message'

describe('message', () => {
  it('строка без подстановок — как есть', () => {
    expect(message('Вся карта')).toBe('Вся карта')
  })

  it('подставляет значения по именам', () => {
    expect(message('Это самый мелкий масштаб — {scale} %', { scale: 10 })).toBe(
      'Это самый мелкий масштаб — 10 %',
    )
    expect(message('{from} → {to}', { from: 'Выбор', to: 'Запись' })).toBe('Выбор → Запись')
  })

  it('select берёт ветку значения, иначе other', () => {
    const toggle = '{state, select, open {Скрыть панель} other {Показать панель}}'
    expect(message(toggle, { state: 'open' })).toBe('Скрыть панель')
    expect(message(toggle, { state: 'hidden' })).toBe('Показать панель')
  })

  it('внутри ветки — свои подстановки', () => {
    const text = '{kind, select, point {Точка {name}} other {Элемент {name}}}'
    expect(message(text, { kind: 'point', name: '14' })).toBe('Точка 14')
    expect(message(text, { kind: 'lane', name: 'Врач' })).toBe('Элемент Врач')
  })

  it('plural — по правилам русского, «#» — число, точная ветка главнее', () => {
    const text =
      'Ещё {count, plural, =0 {нет} one {# ответ} few {# ответа} many {# ответов} other {# ответа}}'
    expect(message(text, { count: 0 })).toBe('Ещё нет')
    expect(message(text, { count: 1 })).toBe('Ещё 1 ответ')
    expect(message(text, { count: 3 })).toBe('Ещё 3 ответа')
    expect(message(text, { count: 11 })).toBe('Ещё 11 ответов')
    expect(message(text, { count: 21 })).toBe('Ещё 21 ответ')
    expect(message('{count, plural, other {# раз}}', { count: 2 })).toBe('2 раз')
  })

  it('ошибки шаблона и значений не прячет', () => {
    expect(() => message('Точка {name')).toThrow('Нет закрывающей скобки: Точка {name')
    expect(() => message('Точка {name}')).toThrow('Нет значения {name}')
    expect(() => message('{kind, select, point {Точка}}', { kind: 'lane' })).toThrow(
      'Нет ветки other',
    )
  })
})
