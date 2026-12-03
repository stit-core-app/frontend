import type { XpmMap, XpmNode } from '@/entities/xpm-map'
import {
  addedId,
  type Barrier,
  channelDraft,
  channelOf,
  feederOf,
  freshEntry,
  isThing,
  listDraft,
  markOf,
  replaced,
  textOf,
  withBasis,
  withChannel,
  withMark,
  withRemedies,
  withText,
} from './block'

const point = (id: string, lane: string, fields: Partial<XpmNode> = {}): XpmNode => ({
  id,
  type: 'point',
  lane,
  name: `Точка ${id}`,
  ...fields,
})

describe('пункты блока под точкой', () => {
  it('новый пункт: вход, действие и выход — строкой, средство — кандидатом, барьер — записью', () => {
    expect(freshEntry('in', 'направление')).toBe('направление')
    expect(freshEntry('actions', 'звонит')).toBe('звонит')
    expect(freshEntry('out', 'талон')).toBe('талон')
    expect(freshEntry('means', 'сайт')).toEqual({ text: 'сайт', status: 'кандидат' })
    expect(freshEntry('barriers', 'нет окон')).toEqual({ text: 'нет окон' })
  })

  it('текст пункта: строка остаётся строкой, у записи меняется только текст', () => {
    expect(withText('полис', 'паспорт')).toBe('паспорт')
    expect(withText({ text: 'полис', channel: 'mail', nature: 'вещь' }, 'паспорт')).toEqual({
      text: 'паспорт',
      channel: 'mail',
      nature: 'вещь',
    })
    expect(textOf('полис')).toBe('полис')
    expect(textOf({ text: 'паспорт' })).toBe('паспорт')
  })

  it('канал: строка становится записью; снятый канал оставляет строку, если больше ничего нет', () => {
    expect(withChannel('полис', 'mail')).toEqual({ text: 'полис', channel: 'mail' })
    expect(withChannel({ text: 'полис', channel: 'mail' }, 'phone')).toEqual({
      text: 'полис',
      channel: 'phone',
    })
    expect(withChannel({ text: 'полис', channel: 'mail' }, '')).toBe('полис')
    expect(withChannel({ text: 'полис', nature: 'вещь', channel: 'mail' }, '')).toEqual({
      text: 'полис',
      nature: 'вещь',
    })
    expect(withChannel({ text: 'сайт', status: 'есть', channel: 'web' }, '')).toEqual({
      text: 'сайт',
      status: 'есть',
    })
    expect(channelOf('полис')).toBe('')
    expect(channelOf({ text: 'полис' })).toBe('')
    expect(channelOf({ text: 'полис', channel: 'mail' })).toBe('mail')
  })

  it('пометка: у средства снятия без пометки — кандидат; выбранная пишется записью', () => {
    expect(markOf('лист ожидания')).toBe('кандидат')
    expect(markOf({ text: 'лист ожидания' })).toBe('кандидат')
    expect(markOf({ text: 'сайт', status: 'строим' })).toBe('строим')
    expect(withMark('лист ожидания', 'есть')).toEqual({ text: 'лист ожидания', status: 'есть' })
    expect(withMark({ text: 'сайт', status: 'кандидат', channel: 'web' }, 'строим')).toEqual({
      text: 'сайт',
      status: 'строим',
      channel: 'web',
    })
  })

  it('«вещь» — только у пункта с природой «вещь»', () => {
    expect(isThing({ text: 'полис', nature: 'вещь' })).toBe(true)
    expect(isThing({ text: 'запись', nature: 'данные' })).toBe(false)
    expect(isThing('полис')).toBe(false)
  })

  it('барьер: основа и средства снятия; пустые снимают поле', () => {
    const barrier: Barrier = { text: 'нет окон', basis: 'гипотеза', remedies: ['лист ожидания'] }
    expect(withBasis(barrier, 'допущение')).toEqual({ ...barrier, basis: 'допущение' })
    expect(withBasis(barrier, '')).toEqual({ text: 'нет окон', remedies: ['лист ожидания'] })
    expect(withRemedies(barrier, ['лист ожидания', 'запись онлайн'])).toEqual({
      ...barrier,
      remedies: ['лист ожидания', 'запись онлайн'],
    })
    expect(withRemedies(barrier, [])).toEqual({ text: 'нет окон', basis: 'гипотеза' })
  })

  it('список: пункт заменяется на своём месте, null его убирает', () => {
    expect(replaced(['а', 'б', 'в'], 1, 'Б')).toEqual(['а', 'Б', 'в'])
    expect(replaced(['а', 'б', 'в'], 1, null)).toEqual(['а', 'в'])
    expect(replaced(['а'], 0, null)).toEqual([])
  })

  it('подраздел целиком — правка поля точки; пустой список снимает поле', () => {
    expect(listDraft('zapis', 'point', '3', 'in', ['полис'])).toEqual({
      action: 'edit',
      target: { ref: 'xpm:point:zapis/3', field: 'in' },
      value: ['полис'],
    })
    expect(listDraft('zapis', 'point', '3', 'barriers', [])).toEqual({
      action: 'edit',
      target: { ref: 'xpm:point:zapis/3', field: 'barriers' },
      value: null,
    })
  })
})

describe('новый канал', () => {
  it('правка карты: добавление канала с именем, id даёт сервер', () => {
    expect(channelDraft('zapis', 'Телеграм')).toEqual({
      action: 'add',
      target: { ref: 'xpm:channel:zapis' },
      value: { name: 'Телеграм' },
    })
  })

  it('id добавленного элемента своего вида из ответа сервера', () => {
    const items = [
      { ref: 'xpm:point:zapis/3', op: 'изменение' },
      { ref: 'xpm:channel:zapis/sayt', op: 'изменение' },
      { ref: 'xpm:point:zapis/4', op: 'добавление' },
      { ref: 'xpm:channel:zapis/telegram', op: 'добавление' },
    ]
    expect(addedId(items, 'channel')).toBe('telegram')
    expect(addedId(items, 'point')).toBe('4')
    expect(addedId(items.slice(0, 2), 'channel')).toBeUndefined()
  })
})

describe('вход по умолчанию', () => {
  const map = (links: XpmMap['links']): XpmMap => ({
    xpm: 4,
    map: { name: 'Карта', modality: 'как есть', status: 'draft' },
    lanes: [
      { id: 'a', name: 'Пациент', kind: 'актор' },
      { id: 'b', name: 'Клиника', kind: 'агент' },
    ],
    nodes: [
      point('1', 'a'),
      point('2', 'b'),
      { id: 'Т1', type: 'trigger', lane: 'a', name: 'Есть полис?' },
      point('3', 'a'),
      point('4', 'a'),
    ],
    links,
  })
  const target = point('4', 'a')

  it('выход точки своей дорожки, из которой в эту ведёт линия тока', () => {
    expect(feederOf(target, map([{ from: '3', to: '4', type: 'ток' }]))?.id).toBe('3')
    expect(
      feederOf(
        target,
        map([
          { from: '2', to: '4', type: 'ток' },
          { from: 'Т1', to: '4', type: 'ток' },
          { from: '1', to: '4', type: 'ток' },
        ]),
      )?.id,
    ).toBe('1')
  })

  it('не берёт взаимодействие, чужую дорожку, триггер и линию из этой точки', () => {
    expect(feederOf(target, map([{ from: '3', to: '4', type: 'взаимодействие' }]))).toBeUndefined()
    expect(feederOf(target, map([{ from: '2', to: '4', type: 'ток' }]))).toBeUndefined()
    expect(feederOf(target, map([{ from: 'Т1', to: '4', type: 'ток' }]))).toBeUndefined()
    expect(feederOf(target, map([{ from: '4', to: '3', type: 'ток' }]))).toBeUndefined()
    expect(feederOf(target, map(undefined))).toBeUndefined()
  })
})
