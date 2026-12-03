import { t } from '@/shared/i18n'
import { event, flow, makeMap, point, touch, trigger } from '../testing'
import { get, need, nth } from './access'
import type { MapText } from './labels'
import { buildModel } from './model'
import { lineTip, MEANS_STATUS, nodeTip, sectionTip, textTip } from './tips'

const text = (key: Parameters<typeof t>[0]) => t(key)

describe('подсказка знака — что значит обозначение', () => {
  it('ключевая точка и её виды: опциональная, вне контроля, совместная, в разработке', () => {
    expect(text(nodeTip(get(buildModel(makeMap({ nodes: [point('1')] })).nodes, '1')))).toBe(
      'Ключевая точка — участник решает, что-то меняется или участники встречаются',
    )
    const node = (more: Record<string, unknown>) => ({
      ...point('1'),
      ...more,
    })
    const tipOf = (more: Record<string, unknown>) =>
      nodeTip(nth(makeMap({ nodes: [node(more)] }).nodes, 0))
    expect(tipOf({ optional: true })).toBe('karta.karta-processa.sign-point-optional.tooltip')
    expect(tipOf({ control: 'вне контроля' })).toBe(
      'karta.karta-processa.sign-point-outside.tooltip',
    )
    expect(tipOf({ control: 'под контролем' })).toBe('karta.karta-processa.sign-point.tooltip')
    expect(tipOf({ joint: ['Врач'] })).toBe('karta.karta-processa.sign-point-joint.tooltip')
    expect(tipOf({ joint: [] })).toBe('karta.karta-processa.sign-point.tooltip')
    expect(tipOf({ wip: true })).toBe('karta.karta-processa.sign-wip.tooltip')
  })

  it('триггер — развилка; событие — по назначению, без него — событие вообще', () => {
    const [ask, start, mark, run, signal, notch, plain] = makeMap({
      nodes: [
        trigger('1'),
        event('2', 'a', { role: 'старт' }),
        event('3', 'a', { role: 'веха' }),
        event('4', 'a', { role: 'управляющее' }),
        event('5', 'a', { role: 'внешний сигнал' }),
        event('6', 'a', { role: 'зарубка' }),
        event('7'),
      ],
    }).nodes
    expect(
      [ask, start, mark, run, signal, notch, plain].map((node) => nodeTip(need(node))),
    ).toEqual([
      'karta.karta-processa.sign-trigger.tooltip',
      'karta.karta-processa.sign-event-start.tooltip',
      'karta.karta-processa.sign-event-milestone.tooltip',
      'karta.karta-processa.sign-event-control.tooltip',
      'karta.karta-processa.sign-event-signal.tooltip',
      'karta.karta-processa.sign-event-notch.tooltip',
      'karta.karta-processa.sign-event.tooltip',
    ])
  })
})

describe('подсказка линии — вид по нотации', () => {
  const model = buildModel(
    makeMap({
      nodes: [
        point('1'),
        point('2'),
        point('3', 'b'),
        event('4', 'a', { role: 'управляющее' }),
        event('5', 'a', { role: 'старт' }),
        point('6'),
        point('7'),
        point('8', 'b'),
        point('9', 'c'),
        event('10', 'a', { role: 'старт' }),
        point('11'),
        event('12', 'a', { role: 'внешний сигнал' }),
      ],
      links: [
        flow('1', '2'),
        flow('2', '3'),
        flow('6', '4'),
        flow('5', '7'),
        flow('6', '7'),
        flow('7', '6', { back: true }),
        flow('2', '1', { style: 'штриховая' }),
        touch('8', '9'),
        touch('9', '8', { direction: 'синхронное' }),
        touch('3', '9', { delay: { time: 'до суток' } }),
        flow('10', '11'),
        flow('11', '12'),
      ],
    }),
  )
  const tipOf = (from: string, to: string) =>
    lineTip(need(model.wires.find((wire) => wire.from === from && wire.to === to)), model)

  it('ток: сплошной в своей дорожке, передача хода в другую, штриховой, возврат', () => {
    expect(tipOf('1', '2')).toBe('karta.karta-processa.line-flow-solid.tooltip')
    expect(text(tipOf('1', '2'))).toBe(
      'Сплошная линия тока — переход обеспечен, ничто не держит поток',
    )
    expect(tipOf('2', '1')).toBe('karta.karta-processa.line-flow-dashed.tooltip')
    expect(tipOf('7', '6')).toBe('karta.karta-processa.line-back.tooltip')
  })

  it('из точки два тока — параллельные ветки; в другую дорожку один — передача хода', () => {
    expect(tipOf('2', '3')).toBe('karta.karta-processa.line-parallel.tooltip')
    expect(tipOf('6', '7')).toBe('karta.karta-processa.line-parallel.tooltip')
  })

  it('ус к управляющему событию и внешнему сигналу; ус вне сценария — от старта в точку, куда ведёт и другой ток', () => {
    expect(tipOf('6', '4')).toBe('karta.karta-processa.line-whisker-event.tooltip')
    expect(tipOf('11', '12')).toBe('karta.karta-processa.line-whisker-event.tooltip')
    expect(tipOf('5', '7')).toBe('karta.karta-processa.line-whisker.tooltip')
    expect(tipOf('10', '11')).toBe('karta.karta-processa.line-flow-solid.tooltip')
  })

  it('взаимодействие: направленное, одновременное, с задержкой', () => {
    expect(tipOf('8', '9')).toBe('karta.karta-processa.line-interaction-directed.tooltip')
    expect(tipOf('9', '8')).toBe('karta.karta-processa.line-interaction-sync.tooltip')
    expect(tipOf('3', '9')).toBe('karta.karta-processa.line-interaction-delay.tooltip')
  })

  it('передача хода — ток одной ветки в другую дорожку', () => {
    const handover = buildModel(
      makeMap({ nodes: [point('1'), point('2', 'b')], links: [flow('1', '2')] }),
    )
    expect(lineTip(nth(handover.wires, 0), handover)).toBe(
      'karta.karta-processa.line-handover.tooltip',
    )
  })
})

describe('подсказка подписи', () => {
  const model = buildModel(
    makeMap({
      nodes: [point('1'), point('2'), point('3')],
      links: [flow('1', '2', { label: 'да' })],
      zones: [
        { id: 'z1', kind: 'серая зона', from: '1', to: '2' },
        { id: 'z2', kind: 'белое пятно', from: '2', to: '3' },
      ],
    }),
  )
  const label = (kind: MapText['kind'], key: string): MapText => ({ kind, key, box: [0, 0, 1, 1] })

  it('подпись линии — подсказка линии; у канала, задержки, коридора, этапа, зон и «?» — своя; у ряда — нет', () => {
    expect(textTip(label('line', '0'), model)).toBe('karta.karta-processa.line-flow-solid.tooltip')
    expect(textTip(label('branch', '0'), model)).toBe(
      'karta.karta-processa.line-flow-solid.tooltip',
    )
    expect(textTip(label('channel', '0'), model)).toBe('karta.karta-processa.line-channel.tooltip')
    expect(textTip(label('delay', '0'), model)).toBe(
      'karta.karta-processa.line-interaction-delay.tooltip',
    )
    expect(textTip(label('corridor', 'c'), model)).toBe(
      'karta.karta-processa.area-corridor.tooltip',
    )
    expect(textTip(label('stage', 's'), model)).toBe('karta.karta-processa.area-stage.tooltip')
    expect(textTip(label('zone', 'z1'), model)).toBe('karta.karta-processa.area-grey-zone.tooltip')
    expect(textTip(label('zone', 'z2'), model)).toBe('karta.karta-processa.area-blank.tooltip')
    expect(textTip(label('unknown', 'z2'), model)).toBe('karta.karta-processa.area-blank.tooltip')
    expect(textTip(label('joint', '1'), model)).toBe(
      'karta.karta-processa.sign-point-joint.tooltip',
    )
    expect(textTip(label('row', 'a/'), model)).toBeNull()
  })

  it('заголовок раздела блока — что в разделе; у своего раздела карты подсказки нет', () => {
    expect(sectionTip('Вход')).toBe('karta.karta-processa.block-in.tooltip')
    expect(sectionTip('Барьеры')).toBe('karta.karta-processa.block-barriers.tooltip')
    expect(sectionTip('Идеи')).toBe('karta.karta-processa.block-ideas.tooltip')
    expect(sectionTip('Риски')).toBeNull()
  })

  it('пометка средства — по состоянию: есть, строим, кандидат', () => {
    const tag = (status: string) =>
      t('karta.karta-processa.block-means-status.tooltip', {
        status: MEANS_STATUS[status] ?? 'other',
      })
    expect(tag('есть')).toBe('Есть — уже работает')
    expect(tag('строим')).toBe('Строим — решено построить')
    expect(tag('кандидат')).toBe('Кандидат — предложено, не решено')
  })
})
