import type { Finding } from '@/entities/finding'
import type { XpmMap, XpmMapResponse } from '@/entities/xpm-map'
import { t } from '@/shared/i18n'
import type { AlertTone } from '@/shared/ui/alert'

type Zone = NonNullable<XpmMap['zones']>[number]

// Сколько ждёт ответа в каждом разделе «Что разобрать»: правки агента без разбора, находки без ответа, серые зоны и
// белые пятна карты.
export interface ReviewCounts {
  changes: number
  findings: number
  zones: number
}

export function reviewCounts(data: XpmMapResponse, open: number): ReviewCounts {
  return {
    changes: data.pending.length,
    findings: open,
    zones: data.content.zones?.length ?? 0,
  }
}

export const reviewTotal = ({ changes, findings, zones }: ReviewCounts) =>
  changes + findings + zones

// Тяжесть — значком и словом, тон только вторит им: ошибка, предупреждение, к сведению.
export const TONE: Record<Finding['severity'], AlertTone> = {
  ошибка: 'error',
  предупреждение: 'warning',
  подсказка: 'info',
}

// Зона словами, как её называет разбор зоны: вид и участок — «Серая зона, от «Запись» до «Приём»», у одного узла —
// «у точки «Запись»». Узла на карте нет — его id.
export function zoneLabel(content: XpmMap, zone: Zone): string {
  const end = (id: string) => content.nodes.find((node) => node.id === id)
  const name = (id: string) => end(id)?.name ?? id
  const kind = t('karta.element.kind.caption', {
    kind: zone.kind === 'белое пятно' ? 'blank' : 'zone',
  })
  const span =
    zone.from === zone.to
      ? t('karta.nakhodki-i-probely.zone-point.caption', {
          kind: end(zone.from)?.type ?? 'point',
          point: name(zone.from),
        })
      : t('karta.nakhodki-i-probely.zone-span.caption', {
          from: name(zone.from),
          to: name(zone.to),
        })
  return `${kind}, ${span}`
}
