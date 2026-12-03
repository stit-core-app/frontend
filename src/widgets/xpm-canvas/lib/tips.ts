import type { XpmNode } from '@/entities/xpm-map'
import type { TextKey } from '@/shared/i18n'
import { nth } from './access'
import type { MapText } from './labels'
import { type Model, nodeOf, type Wire } from './model'

// Подсказка обозначения на карте говорит, что оно значит, и не повторяет имя. Вид — по данным карты, а не по рисунку.

const EVENT_TIPS: Readonly<Record<string, TextKey>> = {
  старт: 'karta.karta-processa.sign-event-start.tooltip',
  веха: 'karta.karta-processa.sign-event-milestone.tooltip',
  управляющее: 'karta.karta-processa.sign-event-control.tooltip',
  'внешний сигнал': 'karta.karta-processa.sign-event-signal.tooltip',
  зарубка: 'karta.karta-processa.sign-event-notch.tooltip',
}

export function nodeTip(node: XpmNode): TextKey {
  if (node.type === 'trigger') return 'karta.karta-processa.sign-trigger.tooltip'
  if (node.type === 'event') {
    return EVENT_TIPS[node.role ?? ''] ?? 'karta.karta-processa.sign-event.tooltip'
  }
  if (node.optional) return 'karta.karta-processa.sign-point-optional.tooltip'
  if (node.control === 'вне контроля') return 'karta.karta-processa.sign-point-outside.tooltip'
  if (node.joint?.length) return 'karta.karta-processa.sign-point-joint.tooltip'
  if (node.wip) return 'karta.karta-processa.sign-wip.tooltip'
  return 'karta.karta-processa.sign-point.tooltip'
}

// Событие, которое запускает свои цепочки: к нему от точки идёт ус, а не ток. Регулярным выражением, а не списком
// строк: noSecrets принимает слово «управляющее» за ключ.
const LAUNCHES = /^(?:управляющее|внешний сигнал)$/

// Вид линии по нотации. Взаимодействие — с задержкой, одновременное или направленное. Ток — ус к событию, ус вне
// основного сценария (старт, а в его цель ведёт и другой ток), возврат, штриховой, параллельные ветки из точки,
// передача хода в другую дорожку или сплошной. Тока считаются по линиям карты как есть.
export function lineTip(wire: Wire, model: Model): TextKey {
  if (wire.kind === 'touch') {
    if (wire.delay) return 'karta.karta-processa.line-interaction-delay.tooltip'
    return wire.sync
      ? 'karta.karta-processa.line-interaction-sync.tooltip'
      : 'karta.karta-processa.line-interaction-directed.tooltip'
  }
  const from = nodeOf(model, wire.from)
  const to = nodeOf(model, wire.to)
  const flows = model.links.filter(({ type }) => type === 'ток')
  if (from.type === 'point' && to.type === 'event' && LAUNCHES.test(to.role ?? '')) {
    return 'karta.karta-processa.line-whisker-event.tooltip'
  }
  if (
    from.type === 'event' &&
    from.role === 'старт' &&
    flows.some((link) => link.to === to.id && link.from !== from.id)
  ) {
    return 'karta.karta-processa.line-whisker.tooltip'
  }
  if (wire.back) return 'karta.karta-processa.line-back.tooltip'
  if (wire.dashed) return 'karta.karta-processa.line-flow-dashed.tooltip'
  if (from.type === 'point' && flows.filter((link) => link.from === from.id).length > 1) {
    return 'karta.karta-processa.line-parallel.tooltip'
  }
  if (from.lane !== to.lane) return 'karta.karta-processa.line-handover.tooltip'
  return 'karta.karta-processa.line-flow-solid.tooltip'
}

// Подпись на карте: у подписи линии — подсказка её линии, у канала перехода, задержки, коридора, этапа и зоны — своя.
// Имя ряда дорожки — просто имя: подсказки нет.
export function textTip({ kind, key }: MapText, model: Model): TextKey | null {
  switch (kind) {
    case 'line':
    case 'branch':
      return lineTip(nth(model.wires, Number(key)), model)
    case 'channel':
      return 'karta.karta-processa.line-channel.tooltip'
    case 'delay':
      return 'karta.karta-processa.line-interaction-delay.tooltip'
    case 'corridor':
      return 'karta.karta-processa.area-corridor.tooltip'
    case 'stage':
      return 'karta.karta-processa.area-stage.tooltip'
    case 'zone':
      return model.zones.find(({ id }) => id === key)?.kind === 'серая зона'
        ? 'karta.karta-processa.area-grey-zone.tooltip'
        : 'karta.karta-processa.area-blank.tooltip'
    case 'unknown':
      return 'karta.karta-processa.area-blank.tooltip'
    case 'joint':
      return 'karta.karta-processa.sign-point-joint.tooltip'
    default:
      return null
  }
}

// Заголовки разделов блока под точкой; у своих разделов карты подсказки нет.
const SECTION_TIPS: Readonly<Record<string, TextKey>> = {
  'Когда бывает': 'karta.karta-processa.block-condition.tooltip',
  'Вне контроля': 'karta.karta-processa.block-outside.tooltip',
  Вход: 'karta.karta-processa.block-in.tooltip',
  Действия: 'karta.karta-processa.block-actions.tooltip',
  'Таблица решений': 'karta.karta-processa.block-table.tooltip',
  Барьеры: 'karta.karta-processa.block-barriers.tooltip',
  Средства: 'karta.karta-processa.block-means.tooltip',
  Выход: 'karta.karta-processa.block-out.tooltip',
  Мысли: 'karta.karta-processa.block-thoughts.tooltip',
  Чувства: 'karta.karta-processa.block-feelings.tooltip',
  Инсайты: 'karta.karta-processa.block-insights.tooltip',
  Идеи: 'karta.karta-processa.block-ideas.tooltip',
}

export const sectionTip = (title: string): TextKey | null => SECTION_TIPS[title] ?? null

// Пометка средства: строка реестра выбирает текст по состоянию.
export const MEANS_STATUS: Readonly<Record<string, 'ready' | 'building' | 'other'>> = {
  есть: 'ready',
  строим: 'building',
}
