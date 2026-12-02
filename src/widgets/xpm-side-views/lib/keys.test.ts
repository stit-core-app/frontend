import { keysOf } from './keys'

it('строка клавиш реестра — по клавише на kbd: через запятую и через пробел', () => {
  expect(keysOf('Esc')).toEqual(['Esc'])
  expect(keysOf('+ − 0')).toEqual(['+', '−', '0'])
  expect(keysOf('Tab, стрелки')).toEqual(['Tab', 'стрелки'])
  expect(keysOf('Ctrl+Q, Alt+Q')).toEqual(['Ctrl+Q', 'Alt+Q'])
  expect(keysOf('↑ ↓ Home End')).toEqual(['↑', '↓', 'Home', 'End'])
})
