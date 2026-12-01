import { keyed } from './keyed'

it('ключ — текст пункта, у повтора — ещё номер повтора', () => {
  const items = [{ text: 'Звонок' }, { text: 'Письмо' }, { text: 'Звонок' }, { text: 'Звонок' }]

  const list = keyed(items, ({ text }) => text)

  expect(list.map(({ key }) => key)).toEqual(['Звонок', 'Письмо', 'Звонок 1', 'Звонок 2'])
  expect(list.map(({ item }) => item)).toEqual(items)
})
